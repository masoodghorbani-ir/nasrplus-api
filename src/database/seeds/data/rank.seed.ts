import { Rank } from '../../../modules/lookup/models';
import { SeedTableConfig, SeedRankItem } from '../types';

/** Seed data for Rank (1 to 10 + unranked) */
export const rankSeed: SeedTableConfig<SeedRankItem> = {
  tableName: 'Rank',
  model: Rank,
  forceInsertBySeed: true,
  uniqueKey: 'title',
  data: [
    {
      title: 'رتبه 1',
      level: 1,
      description: 'رتبه ۱ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 2',
      level: 2,
      description: 'رتبه ۲ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 3',
      level: 3,
      description: 'رتبه ۳ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 4',
      level: 4,
      description: 'رتبه ۴ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 5',
      level: 5,
      description: 'رتبه ۵ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 6',
      level: 6,
      description: 'رتبه ۶ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 7',
      level: 7,
      description: 'رتبه ۷ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 8',
      level: 8,
      description: 'رتبه ۸ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 9',
      level: 9,
      description: 'رتبه ۹ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'رتبه 10',
      level: 10,
      description: 'رتبه ۱۰ در نصر پلاس',
      isActive: true,
    },
    {
      title: 'بدون رتبه',
      description: 'فاقد رتبه در نصر پلاس',
      isActive: true,
    },
  ],
};
