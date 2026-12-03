export interface ModelInfo {
  /** Value for the `models=` query parameter. */
  id: string;
  /** Suffix used in response keys and the metadata path. */
  suffix: string;
  name: string;
  /** Control + perturbed members. */
  expectedRuns: number;
  licence: string;
}

export const MODELS: ReadonlyArray<ModelInfo> = [
  {
    id: 'ecmwf_ifs025',
    suffix: 'ecmwf_ifs025_ensemble',
    name: 'ECMWF IFS ENS 0.25°',
    expectedRuns: 51,
    licence: 'ECMWF data, CC BY 4.0',
  },
  {
    id: 'gfs025',
    suffix: 'ncep_gefs025',
    name: 'NOAA GEFS 0.25°',
    expectedRuns: 31,
    licence: 'NOAA GEFS, public domain',
  },
];

export function modelById(id: string): ModelInfo {
  return MODELS.find((m) => m.id === id) ?? MODELS[0];
}
