# CV Visual Atlas · 计算机视觉知识图鉴

《计算机视觉》课程（第 1–6 章）的交互式知识图鉴。每个知识点按 **原理图解 → 白盒实验台 → 数据集标本** 三段式展开；全部实验在浏览器中用 Canvas 2D / SVG 实时计算，样本均来自公开的真实数据集，模型输出均为真实模型在这些样本上的推理结果。

- 技术栈：Vite 6 · React 19 · TypeScript · Tailwind CSS v4 · KaTeX · Lucide
- 零后端、零 WASM / 深度学习运行时；HashRouter + 相对路径，可直接部署到 GitHub Pages
- 页面：总览（Ch.1 + Ch.7–9 预告）· Ch.2–Ch.6 五个展厅（44 个白盒实验台）· 数据集显微镜（14 个数据集）

## 运行

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build → dist/
npm run preview    # 本地预览 dist/
```

## 部署到 GitHub Pages

仓库推到 GitHub 后，在 *Settings → Pages* 里把 Source 设为 **GitHub Actions**，`.github/workflows/deploy.yml` 会在每次推送 `main` 时自动构建并发布。由于 `vite.config.ts` 中 `base: './'` 且使用 HashRouter，任意仓库名都无需修改配置。

## 目录

```
src/
  pages/            OverviewPage · ChapterPage · DatasetsPage
  data/             chapters.ts（依据讲义编写的三段式内容）· datasets.ts（数据集档案）
  components/common TopNav · LabCard · MathBlock · ImageCompareSlider · Figure · Charts · controls
  components/labs/  ch1–ch6 与 datasets 的实验台（registry.ts 按需懒加载）
  lib/cv/           浏览器端算法：滤波、Canny、K-Means/SLIC/Mean Shift、分水岭、LBP、HOG、
                    单应矩阵 DLT + RANSAC、LeNet-5 前向、Haar 级联、选择性搜索、RoIPool/RoIAlign、
                    NMS、指纹增强与细节点、虹膜 Rubber-Sheet 与 Gabor 编码 …
public/assets/      由 scripts/ 生成的真实数据样本与模型输出
scripts/            资产流水线（Python），见 scripts/README.md
```

## 可复现性与自检

几个实验台内置了与离线结果的交叉验证，页面上会显示结果：

| 实验台 | 自检 |
| --- | --- |
| LeNet-5 透视 | 浏览器前向推理与 PyTorch 对 144 个 MNIST 样本的预测逐一比对（全部一致） |
| 滑动窗口 HOG + SVM | 浏览器对参考车辆块的 SVM 得分与 Python 训练端一致 |
| 图像拼接 RANSAC | 估计的单应矩阵与 `cv2.findHomography` 的结果对照 |
| Viola-Jones 级联 | 浏览器运行 OpenCV 的人脸级联，与 OpenCV `detectMultiScale` 的检测框对照 |
| 虹膜编码 | 浏览器 Gabor 相位码与 Python 端逐位比对（≥ 99.8% 一致） |
| FaceNet | Anthony_Hopkins_0001/0002 的嵌入距离 0.7742，与上机 6 报告一致 |

## 数据来源

| 数据集 | 用途 | 获取方式 |
| --- | --- | --- |
| 课程素材（lena / rice / noise / in1 / in2 / Eiffel / mecca06 / shapessm / solvay） | Ch.1–Ch.5 | 上机压缩包 |
| MNIST | LeNet-5 训练与测试 | 官方 idx 文件 |
| CIFAR-10 · Imagenette（ImageNet 子集）· Oxford-IIIT Pet · LFW · CASIA-Iris-Interval · FVC2000/2004 | 分类粒度、人脸、虹膜、指纹 | Hugging Face Hub 上的原始文件 |
| PASCAL VOC 2012 | 包围盒、语义 / 实例分割真值 | VOCdevkit 原始文件 |
| MS COCO 2017 val | 实例多边形、关键点、图像描述 | 官方 annotations 压缩包（按需读取） |
| WIDER FACE val | 人脸框与属性真值 | 官方压缩包（按需读取） |
| Stanford Background · GTI/KITTI 车辆 · 7 类场景 | 分割、滑窗检测、词袋 | 上机 6 / 上机 3 素材 |
| Middlebury Stereo 2003 | RGB-D 与点云 | 官方网站 |

模型：LeNet-5（本项目在 MNIST 上训练）、HOG + 线性 SVM（本项目在 GTI/KITTI 上训练）、RetinaFace mobilenet0.25 与 FaceNet 20180402-114759（上机 6 提供的权重）、torchvision FCN-ResNet50 / DeepLabV3-ResNet50 / ResNet-18 官方权重、OpenCV Haar 级联。

各数据集版权归原作者所有，本项目仅用于课程学习。
