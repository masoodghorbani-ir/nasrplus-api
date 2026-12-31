import { Router } from 'express';
import { MemberController } from '../controllers/member.controller';
import { MemberImportController } from '../controllers/member-import.controller';
import { MemberPublicProfileController } from '../controllers/member-public-profile.controller';
import { accessControl, publicRoute } from '../../../common/middlewares/access-control.middleware';
import {
  excelUpload,
  memberPhotoUpload,
  memberCertificateUpload,
  subMemberPhotoUpload,
  memberPublicProfileMediaUpload,
} from '../../../common/middlewares/upload.middleware';

const router = Router();
const memberController = new MemberController();
const memberImportController = new MemberImportController();
const memberPublicProfileController = new MemberPublicProfileController();

// --- Member Portal Auth ---
router.post('/portal/login', publicRoute(), memberController.portalLogin);
router.post(
  '/portal/change-password',
  accessControl('authenticated'),
  memberController.changePassword
);

// --- Excel Import Routes ---
router.post(
  '/import/preview',
  accessControl('private', 'members:create'),
  excelUpload.single('file'),
  memberImportController.preview
);
router.post(
  '/import/validate',
  accessControl('private', 'members:create'),
  memberImportController.validate
);
router.post(
  '/import/confirm',
  accessControl('private', 'members:create'),
  memberImportController.confirm
);

// --- Public Landing Statistics Route ---
router.get('/public/stats', publicRoute(), memberController.getPublicStats);

// --- Dashboard Analytics Route ---
router.get('/dashboard/stats', accessControl('private', 'members:read'), memberController.getDashboardStats);

// --- Global Member Skills Routes (Expert Desk) ---
router.get('/skills', accessControl('private', 'members:read'), memberController.getAllSkills);
router.get('/skills/:id', accessControl('private', 'members:read'), memberController.getSkillByIdGlobal);
router.patch('/skills/:id/verify', accessControl('private', 'members:update'), memberController.verifySkillGlobal);

// --- Public & Admin Global Member Public Profile Routes (Expert Desk) ---
router.get(
  '/public-profiles/view/:identifier',
  publicRoute(),
  memberPublicProfileController.getPublicProfileByIdentifier
);
router.get(
  '/public-profiles',
  accessControl('private', 'members:read'),
  memberPublicProfileController.getAllPublicProfiles
);
router.get(
  '/public-profiles/:id',
  accessControl('private', 'members:read'),
  memberPublicProfileController.getPublicProfileByIdGlobal
);
router.put(
  '/public-profiles/:id',
  accessControl('private', 'members:update'),
  memberPublicProfileController.updatePublicProfileGlobal
);
router.patch(
  '/public-profiles/:id/verify',
  accessControl('private', 'members:update'),
  memberPublicProfileController.verifyPublicProfileGlobal
);
router.delete(
  '/public-profiles/:id',
  accessControl('private', 'members:delete'),
  memberPublicProfileController.deletePublicProfileGlobal
);

// --- Global Sub-Members Routes (Admin Directory & Code Lookup / Public Inquiry) ---
router.get('/sub-members/inquiry', publicRoute(), memberController.publicInquireSubMember);
router.get('/sub-members/lookup', accessControl('private', 'members:read'), memberController.lookupSubMemberByCode);
router.get('/sub-members/lookup/:code', accessControl('private', 'members:read'), memberController.lookupSubMemberByCode);
router.get('/sub-members', accessControl('private', 'members:read'), memberController.getAllSubMembers);

// --- Core Member Routes ---
router.get('/', accessControl('private', 'members:read'), memberController.getMembers);
router.post('/', accessControl('private', 'members:create'), memberController.createMember);
router.get('/:id', accessControl('private', 'members:read'), memberController.getMemberById);
router.put('/:id', accessControl('private', 'members:update'), memberController.updateMember);
router.post('/:id/password', accessControl('private', 'members:update'), memberController.setPassword);
router.delete('/:id', accessControl('private', 'members:delete'), memberController.deleteMember);

// --- Member Photo Routes ---
router.post(
  '/:id/photo',
  accessControl('private', 'members:update'),
  memberPhotoUpload.single('photo'),
  memberController.uploadMemberPhoto
);
router.delete(
  '/:id/photo',
  accessControl('private', 'members:update'),
  memberController.deleteMemberPhoto
);

// --- Member Address Sub-routes ---
router.get('/:id/addresses', accessControl('private', 'members:read'), memberController.getMemberAddresses);
router.post('/:id/addresses', accessControl('private', 'members:update'), memberController.addMemberAddress);
router.put('/:id/addresses/:addressId', accessControl('private', 'members:update'), memberController.updateMemberAddress);
router.delete('/:id/addresses/:addressId', accessControl('private', 'members:update'), memberController.deleteMemberAddress);

// --- Member Telephone Sub-routes ---
router.get('/:id/telephones', accessControl('private', 'members:read'), memberController.getMemberTelephones);
router.post('/:id/telephones', accessControl('private', 'members:update'), memberController.addMemberTelephone);
router.put('/:id/telephones/:telephoneId', accessControl('private', 'members:update'), memberController.updateMemberTelephone);
router.delete('/:id/telephones/:telephoneId', accessControl('private', 'members:update'), memberController.deleteMemberTelephone);

// --- Member Academic Qualification Sub-routes ---
router.get(
  '/:id/academic-qualifications',
  accessControl('private', 'members:read'),
  memberController.getMemberAcademicQualifications
);
router.post(
  '/:id/academic-qualifications',
  accessControl('private', 'members:update'),
  memberCertificateUpload.single('certificate'),
  memberController.addMemberAcademicQualification
);
router.put(
  '/:id/academic-qualifications/:qualificationId',
  accessControl('private', 'members:update'),
  memberCertificateUpload.single('certificate'),
  memberController.updateMemberAcademicQualification
);
router.delete(
  '/:id/academic-qualifications/:qualificationId',
  accessControl('private', 'members:update'),
  memberController.deleteMemberAcademicQualification
);
router.patch(
  '/:id/academic-qualifications/:qualificationId/verify',
  accessControl('private', 'members:update'),
  memberController.verifyMemberAcademicQualification
);

// --- Member Skill Sub-routes ---
router.get(
  '/:id/skills',
  accessControl('private', 'members:read'),
  memberController.getMemberSkills
);
router.post(
  '/:id/skills',
  accessControl('private', 'members:update'),
  memberCertificateUpload.single('certificate'),
  memberController.addMemberSkill
);
router.get(
  '/:id/skills/:skillId',
  accessControl('private', 'members:read'),
  memberController.getMemberSkillById
);
router.put(
  '/:id/skills/:skillId',
  accessControl('private', 'members:update'),
  memberCertificateUpload.single('certificate'),
  memberController.updateMemberSkill
);
router.delete(
  '/:id/skills/:skillId',
  accessControl('private', 'members:update'),
  memberController.deleteMemberSkill
);
router.post(
  '/:id/skills/:skillId/certificate',
  accessControl('private', 'members:update'),
  memberCertificateUpload.single('certificate'),
  memberController.uploadSkillCertificate
);
router.delete(
  '/:id/skills/:skillId/certificate',
  accessControl('private', 'members:update'),
  memberController.deleteSkillCertificate
);
router.patch(
  '/:id/skills/:skillId/verify',
  accessControl('private', 'members:update'),
  memberController.verifyMemberSkill
);

// --- Member Sub-Members Sub-routes (Admin & Member Portal Self-Access) ---
router.get(
  '/:id/sub-members',
  accessControl('private', 'members:read'),
  memberController.getMemberSubMembers
);
router.post(
  '/:id/sub-members',
  accessControl('private', 'members:update'),
  subMemberPhotoUpload.single('photo'),
  memberController.addMemberSubMember
);
router.get(
  '/:id/sub-members/:subMemberId',
  accessControl('private', 'members:read'),
  memberController.getMemberSubMemberById
);
router.put(
  '/:id/sub-members/:subMemberId',
  accessControl('private', 'members:update'),
  subMemberPhotoUpload.single('photo'),
  memberController.updateMemberSubMember
);
router.delete(
  '/:id/sub-members/:subMemberId',
  accessControl('private', 'members:update'),
  memberController.deleteMemberSubMember
);
router.post(
  '/:id/sub-members/:subMemberId/photo',
  accessControl('private', 'members:update'),
  subMemberPhotoUpload.single('photo'),
  memberController.uploadSubMemberPhoto
);
router.delete(
  '/:id/sub-members/:subMemberId/photo',
  accessControl('private', 'members:update'),
  memberController.deleteSubMemberPhoto
);

// --- Member Public Profile Sub-routes (Admin & Member Portal Self-Access) ---
router.get(
  '/:id/public-profile',
  accessControl('private', 'members:read'),
  memberPublicProfileController.getMemberPublicProfile
);
router.put(
  '/:id/public-profile',
  accessControl('private', 'members:update'),
  memberPublicProfileController.upsertMemberPublicProfile
);
router.post(
  '/:id/public-profile/banner',
  accessControl('private', 'members:update'),
  memberPublicProfileMediaUpload.single('file'),
  memberPublicProfileController.uploadBanner
);
router.delete(
  '/:id/public-profile/banner',
  accessControl('private', 'members:update'),
  memberPublicProfileController.deleteBanner
);
router.post(
  '/:id/public-profile/logo',
  accessControl('private', 'members:update'),
  memberPublicProfileMediaUpload.single('file'),
  memberPublicProfileController.uploadLogo
);
router.delete(
  '/:id/public-profile/logo',
  accessControl('private', 'members:update'),
  memberPublicProfileController.deleteLogo
);
router.patch(
  '/:id/public-profile/verify',
  accessControl('private', 'members:update'),
  memberPublicProfileController.verifyMemberPublicProfile
);
router.delete(
  '/:id/public-profile',
  accessControl('private', 'members:update'),
  memberPublicProfileController.deleteMemberPublicProfile
);

export const memberRoutes = router;
