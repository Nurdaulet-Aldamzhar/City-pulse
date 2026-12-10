import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";

import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AnonymousComplaintClaimsService } from "./anonymous-complaint-claims.service";
import { ComplaintPhotosService } from "./complaint-photos.service";
import { ComplaintsController } from "./complaints.controller";
import { ComplaintsService } from "./complaints.service";

@Module({
  imports: [
    JwtModule.register({
      secret:
        process.env.JWT_SECRET ??
        "citypulse-local-development-secret-change-before-deployment",
    }),
  ],
  controllers: [ComplaintsController],
  providers: [
    ComplaintsService,
    JwtAuthGuard,
    AnonymousComplaintClaimsService,
    ComplaintPhotosService,
  ],
  exports: [ComplaintsService, ComplaintPhotosService],
})
export class ComplaintsModule {}
