import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

type LabComp = LazyExoticComponent<ComponentType>

/** key -> lazily loaded lab component. Keys are referenced from data/chapters.ts. */
export const LABS: Record<string, LabComp> = {
  // ch1 (overview page)
  'ch1-pixels': lazy(() => import('./ch1/PixelVsSemanticLab')),
  'ch1-timeline': lazy(() => import('./ch1/TimelineLab')),

  // ch2
  'ch2-digital-image': lazy(() => import('./ch2/DigitalImageLab')),
  'ch2-thin-lens': lazy(() => import('./ch2/ThinLensLab')),
  'ch2-lbp': lazy(() => import('./ch2/LBPLab')),
  'ch2-hog': lazy(() => import('./ch2/HOGLab')),
  'ch2-sift': lazy(() => import('./ch2/SIFTLab')),
  'ch2-transform': lazy(() => import('./ch2/TransformLab')),
  'ch2-stitch': lazy(() => import('./ch2/StitchLab')),
  'ch2-conv-pool': lazy(() => import('./ch2/ConvPoolLab')),

  // ch3
  'ch3-granularity': lazy(() => import('./ch3/GranularityLab')),
  'ch3-text-bow': lazy(() => import('./ch3/TextBowLab')),
  'ch3-bow-pipeline': lazy(() => import('./ch3/BowPipelineLab')),
  'ch3-lenet': lazy(() => import('./ch3/LeNetLab')),
  'ch3-arch': lazy(() => import('./ch3/ArchEvolutionLab')),

  // ch4
  'ch4-seg-tasks': lazy(() => import('./ch4/SegTasksLab')),
  'ch4-kmeans': lazy(() => import('./ch4/KMeansLab')),
  'ch4-meanshift': lazy(() => import('./ch4/MeanShiftLab')),
  'ch4-slic': lazy(() => import('./ch4/SLICLab')),
  'ch4-canny': lazy(() => import('./ch4/CannyLab')),
  'ch4-threshold': lazy(() => import('./ch4/ThresholdLab')),
  'ch4-watershed': lazy(() => import('./ch4/WatershedLab')),
  'ch4-upsample': lazy(() => import('./ch4/UpsampleLab')),
  'ch4-deepseg': lazy(() => import('./ch4/DeepSegLab')),

  // ch5
  'ch5-iou-anchor': lazy(() => import('./ch5/IoUAnchorLab')),
  'ch5-nms': lazy(() => import('./ch5/NMSLab')),
  'ch5-sliding': lazy(() => import('./ch5/SlidingWindowLab')),
  'ch5-selective': lazy(() => import('./ch5/SelectiveSearchLab')),
  'ch5-viola-jones': lazy(() => import('./ch5/ViolaJonesLab')),
  'ch5-dpm': lazy(() => import('./ch5/DPMLab')),
  'ch5-rcnn': lazy(() => import('./ch5/RCNNFamilyLab')),
  'ch5-roi': lazy(() => import('./ch5/RoIAlignLab')),
  'ch5-yolo': lazy(() => import('./ch5/YOLOGridLab')),

  // ch6
  'ch6-units': lazy(() => import('./ch6/RecognitionUnitsLab')),
  'ch6-biometric-matrix': lazy(() => import('./ch6/BiometricMatrixLab')),
  'ch6-fp-sensors': lazy(() => import('./ch6/FingerprintSensorsLab')),
  'ch6-fp-enhance': lazy(() => import('./ch6/FingerprintEnhanceLab')),
  'ch6-iris-sheet': lazy(() => import('./ch6/IrisSheetLab')),
  'ch6-iris-roc': lazy(() => import('./ch6/IrisROCLab')),
  'ch6-face-eras': lazy(() => import('./ch6/FaceErasLab')),
  'ch6-lbp-face': lazy(() => import('./ch6/LBPFaceLab')),
  'ch6-retinaface': lazy(() => import('./ch6/RetinaFaceLab')),
  'ch6-facenet': lazy(() => import('./ch6/FaceNetLab')),
  'ch6-arcface': lazy(() => import('./ch6/ArcFaceLab')),
}
