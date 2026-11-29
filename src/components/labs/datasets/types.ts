export interface VocSample {
  id: string
  src: string
  cls: string
  obj: string
  w: number
  h: number
  objects: { name: string; box: number[]; pose: string; truncated: number; difficult: number }[]
  pixelClasses: number[]
}
export interface CocoInst {
  id: number
  cat: string
  super: string
  bbox: number[]
  area: number
  poly: number[][]
}
export interface CocoSample {
  id: number
  file: string
  src: string
  w: number
  h: number
  instances: CocoInst[]
  keypoints: { id: number; bbox: number[]; num: number; kp: number[] }[]
  captions: string[]
}
export interface WiderFace {
  box: number[]
  blur: number
  expression: number
  illumination: number
  invalid: number
  occlusion: number
  pose: number
}
export interface DatasetsJson {
  mnist: { countsTest: number[]; countsTrain: number[]; mean: string }
  cifar10: { sprite: string; classes: { label: string; rows: number[] }[]; tile: number }
  imagenet: { split: string; samples: { src: string; wnid: string; label: string; row: number; w: number; h: number }[] }
  voc: { classes: string[]; palette: number[][]; samples: VocSample[] }
  coco: {
    samples: CocoSample[]
    keypointNames: string[]
    skeleton: number[][]
    stats: { images: number; instances: number; crowd: number; categories: number; persons: number; topCategories: [string, number][]; sizes: Record<string, number>; captions: number }
  }
  stanford_bg: { classes: string[]; zh: string[]; colors: number[][]; samples: { id: string; src: string; labels: string; w: number; h: number }[]; pixelFreq: number[]; unknownFreq: number; images: number }
  wider: {
    samples: { name: string; event: string; src: string; w: number; h: number; scale: number; faces: WiderFace[] }[]
    stats: { images: number; faces: number; blur: Record<string, number>; occlusion: Record<string, number>; pose: Record<string, number>; illumination: Record<string, number>; expression: Record<string, number>; invalid: Record<string, number>; heightBins: number[]; heightHist: number[] }
  }
  lfw: { samples: { person: string; file: string; src: string }[] }
}
