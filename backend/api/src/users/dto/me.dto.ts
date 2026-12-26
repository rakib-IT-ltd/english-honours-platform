import { ApiProperty } from '@nestjs/swagger';
import { SUPPORTED_LANGUAGES } from '@ehp/shared-types';

export class StudentProfileDto {
  @ApiProperty({ type: String }) universityId!: string;
  @ApiProperty({ type: String }) academicProgramId!: string;
  @ApiProperty({ type: String, description: 'Shared academic level.' }) academicLevelId!: string;
  @ApiProperty({ type: String, nullable: true }) academicSessionId!: string | null;
}

export class MeDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) email!: string;
  @ApiProperty({ type: String, nullable: true }) displayName!: string | null;
  @ApiProperty({ enum: ['STUDENT', 'EDITOR', 'OWNER'] }) role!: 'STUDENT' | 'EDITOR' | 'OWNER';
  @ApiProperty({ enum: SUPPORTED_LANGUAGES, description: 'Interface language.' })
  preferredLanguage!: string;
  @ApiProperty({
    enum: SUPPORTED_LANGUAGES,
    description: 'Academic content language: the language study material opens in.',
  })
  contentLanguage!: string;
  @ApiProperty({
    type: Boolean,
    description: 'Whether the sign-in provider has confirmed this e-mail address.',
  })
  emailVerified!: boolean;
  @ApiProperty({ type: StudentProfileDto, nullable: true }) profile!: StudentProfileDto | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) rollNumber!: string | null;
  @ApiProperty({ type: String, nullable: true }) registrationNumber!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Session as the student writes it' })
  sessionLabel!: string | null;
  @ApiProperty({ type: String, nullable: true }) collegeName!: string | null;
  @ApiProperty({ type: Boolean, description: 'Whether a profile photo is stored (GET /me/photo)' })
  hasPhoto!: boolean;
  @ApiProperty({ type: String, nullable: true, description: 'When the photo last changed' })
  photoUpdatedAt!: string | null;
}

export class UpdateMeBody {
  @ApiProperty({ type: String, nullable: true, required: false, maxLength: 100 })
  displayName?: string | null;
  @ApiProperty({ enum: SUPPORTED_LANGUAGES, required: false }) preferredLanguage?: string;
  @ApiProperty({ enum: SUPPORTED_LANGUAGES, required: false }) contentLanguage?: string;
  @ApiProperty({ type: String, nullable: true, required: false, description: '7-15 digits' })
  phone?: string | null;
  @ApiProperty({ type: String, nullable: true, required: false, maxLength: 100 })
  rollNumber?: string | null;
  @ApiProperty({ type: String, nullable: true, required: false, maxLength: 100 })
  registrationNumber?: string | null;
  @ApiProperty({ type: String, nullable: true, required: false, maxLength: 100 })
  sessionLabel?: string | null;
  @ApiProperty({ type: String, nullable: true, required: false, maxLength: 100 })
  collegeName?: string | null;
}

export class SaveProfileBody {
  @ApiProperty({ type: String }) universityId!: string;
  @ApiProperty({ type: String }) academicProgramId!: string;
  @ApiProperty({ type: String }) academicLevelId!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    required: false,
    description: 'Optional until the university sessions are loaded from official documents.',
  })
  academicSessionId?: string | null;
}
