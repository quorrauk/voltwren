import { testLessons } from './lessons';

testLessons((l) => l.lang === 'python' && l.set !== 'sample');
