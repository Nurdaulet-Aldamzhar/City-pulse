import "./ComplaintPhotoGallery.css";

export interface ComplaintPhotoItem {
  id: number;
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: number;
}

interface Props {
  photos?: ComplaintPhotoItem[];
}

export function ComplaintPhotoGallery({ photos = [] }: Props) {
  if (photos.length === 0) {
    return null;
  }

  return (
    <div className="cp-photo-gallery">
      <div className="cp-photo-gallery__heading">
        <strong>Фотографии проблемы</strong>
        <span>{photos.length}</span>
      </div>

      <div className="cp-photo-gallery__grid">
        {photos.map((photo, index) => (
          <a
            className="cp-photo-gallery__item"
            href={photo.url}
            target="_blank"
            rel="noreferrer"
            key={photo.id}
            title="Открыть фотографию"
          >
            <img
              src={photo.url}
              alt={photo.originalName || `Фотография ${index + 1}`}
              loading="lazy"
            />
            <span>↗</span>
          </a>
        ))}
      </div>
    </div>
  );
}
