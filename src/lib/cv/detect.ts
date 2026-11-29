/** boxes are [x1, y1, x2, y2] */
export type Box = [number, number, number, number]

export function area(b: Box) {
  return Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1])
}

export function intersect(a: Box, b: Box): Box {
  return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]
}

export function iou(a: Box, b: Box) {
  const i = intersect(a, b)
  const ia = area(i)
  if (ia <= 0) return 0
  return ia / (area(a) + area(b) - ia)
}

export interface NmsEvent {
  keep: number
  suppressed: number[]
}

/** greedy NMS; returns kept indices (in score order) and the full event log for animation */
export function nms(boxes: Box[], scores: number[], thr: number): { keep: number[]; log: NmsEvent[] } {
  const order = scores.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0]).map((x) => x[1])
  const dead = new Uint8Array(boxes.length)
  const keep: number[] = []
  const log: NmsEvent[] = []
  for (const i of order) {
    if (dead[i]) continue
    keep.push(i)
    const sup: number[] = []
    for (const j of order) {
      if (j === i || dead[j]) continue
      if (keep.includes(j)) continue
      if (iou(boxes[i], boxes[j]) > thr) {
        dead[j] = 1
        sup.push(j)
      }
    }
    log.push({ keep: i, suppressed: sup })
  }
  return { keep, log }
}

/** Faster R-CNN style anchors centred on a feature-map cell */
export function anchorsAt(cx: number, cy: number, scales: number[], ratios: number[]): Box[] {
  const out: Box[] = []
  for (const s of scales)
    for (const r of ratios) {
      // area s², aspect h/w = r
      const w = s / Math.sqrt(r)
      const h = s * Math.sqrt(r)
      out.push([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2])
    }
  return out
}

/** evaluate detections against ground truth at an IoU threshold (greedy by score) */
export function matchDetections(dets: { box: Box; score: number }[], gts: Box[], thr = 0.5) {
  const used = new Uint8Array(gts.length)
  let tp = 0
  const order = dets.map((_, i) => i).sort((a, b) => dets[b].score - dets[a].score)
  const isTp = new Uint8Array(dets.length)
  for (const i of order) {
    let best = -1
    let bi = 0
    gts.forEach((g, k) => {
      if (used[k]) return
      const v = iou(dets[i].box, g)
      if (v > bi) {
        bi = v
        best = k
      }
    })
    if (best >= 0 && bi >= thr) {
      used[best] = 1
      tp++
      isTp[i] = 1
    }
  }
  return { tp, fp: dets.length - tp, fn: gts.length - tp, isTp, gtHit: used }
}
