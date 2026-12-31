import { describe, expect, it } from 'vitest';
import { addTalk, asInput, canTalk, pairProject, takeMessages, talks, TALK_H } from '../src/content/talk';
import type { Project } from '../src/model/types';
import { check } from '../src/model/checks';

describe('two boards talking', () => {
  it('takes messages out of what a program prints, however it is cut up', () => {
    const all = 'Hi\n\x03props|pressed\x04Heard: x\n\x03props|let go\x04end';
    for (let cut = 0; cut <= all.length; cut++) {
      const a = takeMessages(all.slice(0, cut)), b = takeMessages(a.rest + all.slice(cut));
      expect([...a.messages, ...b.messages]).toEqual(['props|pressed', 'props|let go']);
      expect(a.text + b.text + b.rest).toBe('Hi\nHeard: x\nend');
    }
    expect(takeMessages('a\x03never ends\nmore').text).toContain('more');
    expect(asInput('props|hi')).toBe('\x01props|hi\n');
  });
  it('makes a pair that passes the wiring check', () => {
    for (const board of ['esp32', 'xiao', 'c3'] as const) {
      const p = pairProject('Bracelet', board);
      expect(check({ ...p, slug: 'x' } as Project).map((w) => w.text), board).toEqual([]);
      expect(talks(p.files) && canTalk(p.meta)).toBe(true);
    }
  });
  it('adds itself to a program once', () => {
    const files = { 'main.ino': 'void setup() {}\nvoid loop() {}\n' };
    const a = addTalk(files)!;
    expect(a['main.ino']).toMatch(/#include "talk.h"[\s\S]*startTalking[\s\S]*nextMessage/);
    expect(addTalk(a)).toEqual(a);
    expect(a['talk.h']).toBe(TALK_H);
  });
});
