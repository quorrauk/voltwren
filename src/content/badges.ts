import { COURSE } from './course';
import { LESSONS } from './index';

export interface Badge { id: string; name: string; how: string; has: (done: Set<string>) => boolean }
const all = (done: Set<string>, set: string) => LESSONS.filter((l) => l.set === set).every((l) => done.has(l.id));
const count = (done: Set<string>, set: string) => LESSONS.filter((l) => l.set === set && done.has(l.id)).length;

export const BADGES: Badge[] = [
  { id: 'hello', name: 'Hello, world', how: 'Type your first program in Build it yourself.', has: (d) => d.has('build-hello') },
  { id: 'back-to-front', name: 'Back to front', how: 'Finish every Build it yourself tutorial.', has: (d) => COURSE.every((t) => d.has(t.id)) },
  { id: 'first-light', name: 'First light', how: 'Finish "Make a light blink", in either language.', has: (d) => d.has('learn-blink') || d.has('py-blink') },
  { id: 'listener', name: 'Good listener', how: 'Finish a button lesson.', has: (d) => d.has('learn-button') || d.has('py-button') },
  { id: 'electrician', name: 'Current affairs', how: 'Work a switch in Circuits.', has: (d) => d.has('did-circuit') },
  { id: 'grapher', name: 'Graph maker', how: 'Save a run of readings.', has: (d) => d.has('did-save-run') },
  { id: 'bug-1', name: 'Bug spotter', how: 'Fix your first bug.', has: (d) => count(d, 'bug') >= 1 },
  { id: 'bug-5', name: 'Bug hunter', how: 'Fix five bugs.', has: (d) => count(d, 'bug') >= 5 },
  { id: 'bug-all', name: 'Nothing gets past you', how: 'Fix every bug.', has: (d) => all(d, 'bug') },
  { id: 'musician', name: 'Hands-free musician', how: 'Finish a light theremin.', has: (d) => d.has('sample-theremin') || d.has('sample-theremin-py') },
  { id: 'real', name: 'Off the screen', how: 'Upload to a real board.', has: (d) => d.has('did-upload') },
  { id: 'inventor', name: 'Inventor', how: 'Write in an invention log.', has: (d) => d.has('did-log') },
  { id: 'bilingual', name: 'Two languages', how: 'Finish a lesson in Arduino C++ and one in Python.', has: (d) => LESSONS.some((l) => l.lang === 'cpp' && d.has(l.id)) && LESSONS.some((l) => l.lang === 'python' && d.has(l.id)) },
  { id: 'graduate', name: 'Graduate', how: 'Finish every lesson in Learn.', has: (d) => all(d, 'learn') },
];
