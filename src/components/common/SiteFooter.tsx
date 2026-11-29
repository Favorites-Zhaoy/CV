import { BrandMark } from './TopNav'

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line bg-white">
      <div className="mx-auto grid max-w-[1320px] gap-8 px-4 py-10 text-[13px] text-muted sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <BrandMark size={22} />
            <span className="font-semibold text-ink">CV Visual Atlas · 计算机视觉知识图鉴</span>
          </div>
          <p className="mt-3 max-w-md leading-relaxed">
            依据《计算机视觉》课程讲义第 1–6 章与上机实验编写。所有实验在浏览器本地以 Canvas / SVG 计算，
            样本均取自公开的真实数据集，模型输出均为真实模型在这些样本上的推理结果。
          </p>
        </div>
        <div>
          <div className="eyebrow text-faint">Chapters</div>
          <ul className="mt-2 space-y-1">
            <li>Ch.1 概述 · Ch.2 基础知识</li>
            <li>Ch.3 图像分类 · Ch.4 语义分割</li>
            <li>Ch.5 目标检测 · Ch.6 识别技术</li>
          </ul>
        </div>
        <div>
          <div className="eyebrow text-faint">Datasets</div>
          <p className="mt-2 leading-relaxed">
            MNIST · CIFAR-10 · ImageNet · PASCAL VOC · MS COCO · Stanford Background · WIDER FACE · LFW · CASIA-Iris · FVC · GTI/KITTI · Oxford-IIIT Pet · Middlebury
          </p>
        </div>
      </div>
    </footer>
  )
}
