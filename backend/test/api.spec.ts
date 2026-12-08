import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers';

const TOKEN = 'secret-123';
const HEAT = { text: 'В районе X холодные батареи, нет тепла вторые сутки', address: 'ул. Рабочая 7' };

describe('HTTP API', () => {
  describe('без токена администратора', () => {
    let app: INestApplication;
    beforeAll(async () => { app = await createTestApp(); });
    afterAll(() => app.close());

    it('GET /api/health', async () => {
      const res = await request(app.getHttpServer()).get('/api/health').expect(200);
      expect(res.body.ok).toBe(true);
    });

    it('GET /api/config отдаёт районы и категории', async () => {
      const res = await request(app.getHttpServer()).get('/api/config').expect(200);
      expect(res.body.adminProtected).toBe(false);
      expect(res.body.districts.map((d: { id: string }) => d.id)).toContain('x');
      expect(res.body.categories.map((c: { id: string }) => c.id)).toContain('heating');
    });

    it('POST /api/complaints принимает обращение и возвращает разбор', async () => {
      const res = await request(app.getHttpServer()).post('/api/complaints').send(HEAT).expect(201);
      expect(res.body).toMatchObject({
        category: 'heating',
        district: { id: 'x', name: 'Район X' },
        urgency: 3,
        merged: false,
        clusterCount: 1,
      });
      expect(res.body.urgencyReasons).toContain('нет тепла');
    });

    it('второе похожее обращение присоединяется к тому же инциденту', async () => {
      const first = await request(app.getHttpServer()).post('/api/complaints')
        .send({ text: 'Не греют радиаторы в доме', address: 'ул. Заводская 3' }).expect(201);
      const second = await request(app.getHttpServer()).post('/api/complaints')
        .send({ text: 'Холодные батареи, нет отопления', address: 'ул. Рабочая 1' }).expect(201);
      expect(second.body.merged).toBe(true);
      expect(second.body.clusterId).toBe(first.body.clusterId);
    });

    it('слишком короткий и слишком длинный текст отклоняются с понятным сообщением', async () => {
      const short = await request(app.getHttpServer()).post('/api/complaints').send({ text: 'ой' }).expect(400);
      expect(short.body.message).toContain('Опишите проблему подробнее: хотя бы несколько слов.');
      const long = await request(app.getHttpServer()).post('/api/complaints').send({ text: 'я'.repeat(1501) }).expect(400);
      expect(long.body.message).toContain('Текст слишком длинный: до 1500 символов.');
      await request(app.getHttpServer()).post('/api/complaints').send({}).expect(400);
    });

    it('без ADMIN_TOKEN панель открыта', async () => {
      await request(app.getHttpServer()).get('/api/stats').expect(200);
    });
  });

  describe('с токеном администратора', () => {
    let app: INestApplication;
    beforeAll(async () => { app = await createTestApp({ ADMIN_TOKEN: TOKEN, SEED_DEMO: '1' }); });
    afterAll(() => app.close());
    const auth = { 'x-admin-token': TOKEN };

    it('без токена закрыто: данные, поток и смена статуса', async () => {
      const http = request(app.getHttpServer());
      for (const p of ['/api/stats', '/api/alerts', '/api/clusters', '/api/map', '/api/complaints', '/api/stream']) {
        await http.get(p).expect(401);
      }
      await http.patch('/api/clusters/1').send({ status: 'resolved' }).expect(401);
      await http.get('/api/stats').set('x-admin-token', 'wrong-token').expect(401);
    });

    it('но принять обращение жителя можно без токена', async () => {
      await request(app.getHttpServer()).post('/api/complaints').send({ text: 'Яма на дороге у дома' }).expect(201);
    });

    it('демо-данные: счётчики категорий и сигнал о всплеске', async () => {
      const stats = await request(app.getHttpServer()).get('/api/stats').set(auth).expect(200);
      expect(stats.body.byCategory).toMatchObject({ lighting: 92, waste: 64, heating: 43 });
      expect(stats.body.byCategory.roads).toBe(185); // 184 из демо и одно из теста выше

      const alerts = await request(app.getHttpServer()).get('/api/alerts').set(auth).expect(200);
      expect(alerts.body).toHaveLength(1);
      expect(alerts.body[0].messageEn).toBe(
        'Emerging issue detected: 17 complaints about heating in Район X during the last 6 hours.',
      );
    });

    it('новое обращение об отоплении в районе X увеличивает счётчик сигнала', async () => {
      await request(app.getHttpServer()).post('/api/complaints').send(HEAT).expect(201);
      const alerts = await request(app.getHttpServer()).get('/api/alerts').set(auth).expect(200);
      expect(alerts.body[0].count).toBe(18);
    });

    it('карта, инциденты и лента отдают данные', async () => {
      const map = await request(app.getHttpServer()).get('/api/map').set(auth).expect(200);
      expect(map.body.points.length).toBeGreaterThan(300);
      const clusters = await request(app.getHttpServer()).get('/api/clusters?limit=5').set(auth).expect(200);
      expect(clusters.body).toHaveLength(5);
      const feed = await request(app.getHttpServer()).get('/api/complaints?limit=3&category=heating').set(auth).expect(200);
      expect(feed.body).toHaveLength(3);
      expect(feed.body.every((c: { category: string }) => c.category === 'heating')).toBe(true);
    });

    it('статус инцидента меняется, неверные значения отклоняются', async () => {
      const http = request(app.getHttpServer());
      const list = await http.get('/api/clusters?limit=1').set(auth).expect(200);
      const id = list.body[0].id as number;
      await http.patch(`/api/clusters/${id}`).set(auth).send({ status: 'in_progress' }).expect(200);
      const after = await http.get('/api/clusters?status=in_progress').set(auth).expect(200);
      expect(after.body.map((k: { id: number }) => k.id)).toContain(id);
      await http.patch(`/api/clusters/${id}`).set(auth).send({ status: 'что-то' }).expect(400);
      await http.patch('/api/clusters/99999').set(auth).send({ status: 'resolved' }).expect(404);
    });
  });

  describe('ограничение частоты', () => {
    let app: INestApplication;
    beforeAll(async () => { app = await createTestApp({ RATE_LIMIT_PER_MIN: '3' }); });
    afterAll(() => app.close());

    it('после лимита обращения принимаются не сразу (429)', async () => {
      const http = request(app.getHttpServer());
      for (let i = 0; i < 3; i++) await http.post('/api/complaints').send({ text: 'Яма на дороге у дома ' + i }).expect(201);
      await http.post('/api/complaints').send({ text: 'Яма на дороге у дома 4' }).expect(429);
    });
  });
});
