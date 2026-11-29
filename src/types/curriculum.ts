/** Chapter ids that have a full exhibition hall. Ch.1 lives on the overview page. */
export type ChapterId = 'ch1' | 'ch2' | 'ch3' | 'ch4' | 'ch5' | 'ch6'

export type Accent = 'cobalt' | 'signal' | 'jade'

/** A KaTeX formula with an optional plain-language caption. */
export interface Formula {
  tex: string
  caption?: string
}

/**
 * "原理图解" part of a section. Strings may contain inline math written as $...$
 * and **bold** spans; they are rendered by <RichText/>.
 */
export interface Principle {
  points: string[]
  formulas?: Formula[]
  /** optional ordered procedure, rendered as a numbered pipeline */
  steps?: string[]
}

export type DatasetId =
  | 'mnist'
  | 'cifar10'
  | 'imagenet'
  | 'voc'
  | 'coco'
  | 'stanford-bg'
  | 'wider-face'
  | 'lfw'
  | 'gti-kitti'
  | 'casia-iris'
  | 'fvc'
  | 'scene7'
  | 'middlebury'
  | 'oxford-pets'

/** "数据集标本" link from a section to a real dataset. */
export interface SpecimenRef {
  dataset: DatasetId
  note: string
}

export interface SectionMeta {
  /** URL anchor, unique inside a chapter */
  id: string
  /** e.g. "2.1" */
  no: string
  title: string
  en: string
  /** one-sentence summary shown under the heading */
  lead: string
  principle: Principle
  /** keys into the lab registry (components/labs/registry.ts) */
  labs: string[]
  specimens?: SpecimenRef[]
  /** where the material comes from in the lecture slides */
  ppt?: string
}

export interface ChapterMeta {
  id: ChapterId
  no: number
  title: string
  short: string
  en: string
  tagline: string
  summary: string
  accent: Accent
  ppt: string
  sections: SectionMeta[]
}

export interface PreviewChapter {
  no: number
  title: string
  en: string
  topics: string[]
  blurb: string
}

export type Granularity = 'image' | 'box' | 'pixel' | 'instance'

export interface DatasetSample {
  /** path relative to public/, e.g. "assets/datasets/voc/2007_000033.jpg" */
  src: string
  /** human readable id of the original file in the dataset */
  ref: string
  label?: string
}

export interface DatasetMeta {
  id: DatasetId
  name: string
  full: string
  year: number
  org: string
  task: string
  granularity: Granularity[]
  scale: string
  classes: string
  resolution: string
  license: string
  url: string
  /** chapters that use it */
  chapters: ChapterId[]
  blurb: string
}
