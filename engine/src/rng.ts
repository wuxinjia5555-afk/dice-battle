export type Rng = {
  nextInt: (min: number, max: number) => number;
};

export function makeRng(): Rng {
  return {
    nextInt(min: number, max: number) {
      return Math.floor(Math.random() * (max - min + 1)) + min;
    },
  };
}
