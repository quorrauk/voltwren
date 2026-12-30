import { testLessons } from './lessons';

testLessons((l) => l.set === 'bug' && l.lang === 'cpp' && !/[a-h]/.test(l.id[4]!));
