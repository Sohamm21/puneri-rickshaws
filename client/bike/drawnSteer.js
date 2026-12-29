import { BIKE } from '../../shared/config.js';
import { getSteerAngle } from '../rickshaw/driving.js';
import { STEERING } from './measures.js';

// How far to turn the handlebar, as `steer` of model.js. It turns as far as the front wheel does, and flops
// over when the bike lies down. `pose` comes from bikeFall.js.
export function getDrawnSteer({ steer, speed }, pose) {
  const turned = (steer * getSteerAngle(speed, BIKE)) / STEERING.turn;
  return turned - pose.lie * BIKE.fall.barFlop;
}
