import type { Pose } from '@shared/world';
import carry from '../scene/enco-carry.webp';
import flag from '../scene/enco-flag.webp';
import photo from '../scene/enco-photo.webp';
import read from '../scene/enco-read.webp';
import salute from '../scene/enco-salute.webp';
import study from '../scene/enco-study.webp';
import wave from '../scene/enco-wave.webp';
import work from '../scene/enco-work.webp';
import cheer from './img/enco/cheer.webp';
import laptop from './img/enco/laptop.webp';
import point from './img/enco/point.webp';
import think from './img/enco/think.webp';

/** Gambar diam Enco, semuanya setinggi 440 piksel. */
export const POSE_IMAGE: Record<Exclude<Pose, 'none'>, string> = { wave, point, cheer, read, laptop, think, photo, flag, salute, study, work, carry };
