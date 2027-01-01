import { describe, expect, it } from 'vitest';
import { joinFilms, readMp4, writeMp4 } from '../tools/film/mp4.js';

const createFilm = (count, first) => ({
  width: 1080,
  height: 1920,
  frameRate: 30,
  description: Uint8Array.from([1, 100, 0, 51, 255]),
  samples: Array.from({ length: count }, (_, i) => ({
    data: Uint8Array.from({ length: 5 + i }, () => first + i),
    isKey: i === 0
  }))
});
const listData = ({ samples }) => samples.map(({ data }) => [...data]);

describe('film file', () => {
  it('reads back what it has written', () => {
    const film = createFilm(4, 10);
    const read = readMp4(writeMp4(film));
    expect(read).toMatchObject({ width: 1080, height: 1920, frameRate: 30 });
    expect([...read.description]).toEqual([...film.description]);
    expect(listData(read)).toEqual(listData(film));
    expect(read.samples.map(({ isKey }) => isKey)).toEqual([true, false, false, false]);
  });

  it('finds the pictures in a film with sound', () => {
    const film = createFilm(3, 1);
    const sound = {
      channels: 2,
      rate: 48000,
      description: Uint8Array.from([17, 144]),
      samples: [{ data: Uint8Array.from([9, 9, 9]), isKey: true }]
    };
    expect(listData(readMp4(writeMp4(film, sound)))).toEqual(listData(film));
  });

  it('joins films from the same encoder only', () => {
    const joined = joinFilms([createFilm(2, 1), createFilm(3, 50)]);
    expect(joined.samples).toHaveLength(5);
    const other = { ...createFilm(1, 1), description: Uint8Array.from([2]) };
    expect(() => joinFilms([createFilm(1, 1), other])).toThrow();
  });
});
