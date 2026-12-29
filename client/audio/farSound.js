// How loud something sounds from `distance` metres away, from 0 to 1. At `halfVolumeDistance` it is half as
// loud, and beyond `reach` nobody hears it.
export function getFarShare(distance, { halfVolumeDistance, reach }) {
  return distance > reach ? 0 : 1 / (1 + distance / halfVolumeDistance);
}
