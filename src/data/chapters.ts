import type { ChapterId, ChapterMeta, PreviewChapter } from '@/types/curriculum'

/**
 * Curriculum content, written from the lecture slides (PPT/计算机视觉chp*.pdf).
 * Text fields support inline $math$ and **bold**.
 */
export const CHAPTERS: ChapterMeta[] = [
  /* ===================================================================== CH.1 */
  {
    id: 'ch1',
    no: 1,
    title: '计算机视觉概述',
    short: '概述',
    en: 'Introduction',
    tagline: '让机器像人一样“看懂”世界',
    summary:
      '计算机视觉研究如何利用计算机对数字图像或视频进行自动分析，以获取对视觉世界的语义理解和三维结构信息。本章回答“为什么难”“走过了哪些阶段”“要研究什么”。',
    accent: 'cobalt',
    ppt: 'chp1 · 56 页',
    sections: [],
  },

  /* ===================================================================== CH.2 */
  {
    id: 'ch2',
    no: 2,
    title: '基础知识',
    short: '基础',
    en: 'Foundations',
    tagline: '从像素、成像到特征与卷积',
    summary:
      '数字图像的四种表示、照相机成像模型、传统视觉的三个组成模块（预处理 → 特征提取与表示 → 机器学习模型），以及深度学习的两个基本操作：卷积与池化。',
    accent: 'cobalt',
    ppt: 'chp2 · 36 页 ＋ 实例·图像拼接 17 页',
    sections: [
      {
        id: 'digital-image',
        no: '2.1',
        title: '数字图像',
        en: 'Digital Image',
        lead: '同一个场景，可以被记录成灰度、彩色（RGB / HSV）、深度（RGB-D）或点云四种数字形态。',
        principle: {
          points: [
            '**灰度图像**只记录每个像素的强度（灰度值），不记录颜色。',
            '**RGB 模型**用红、绿、蓝三个通道叠加表示颜色；彩色转灰度按 $Gray = 0.3R + 0.59G + 0.11B$。',
            '**HSV 模型**用色调 H、饱和度 S、明度 V 描述颜色，更接近人对颜色的感知，可与 RGB 相互转换。',
            '**深度图像**记录相机到物体表面的距离，常与彩色图绑定为 **RGB-D**。',
            '**点云**是三维空间离散点的集合，每个点含 $(x,y,z)$ 及可选的颜色、反射强度、法线等属性（激光雷达、深度相机）。',
          ],
          formulas: [
            { tex: 'Gray = 0.3R + 0.59G + 0.11B', caption: '彩色 → 灰度（讲义公式）' },
            {
              tex: 'H=\\begin{cases}60\\times\\frac{G-B}{max-min}, & R=max\\\\120+60\\times\\frac{B-R}{max-min}, & G=max\\\\240+60\\times\\frac{R-G}{max-min}, & B=max\\end{cases}\\quad S=\\frac{max-min}{max},\\; V=max',
              caption: 'RGB → HSV（H<0 时加 360）',
            },
          ],
        },
        labs: ['ch2-digital-image'],
        specimens: [{ dataset: 'middlebury', note: 'Middlebury 2003 立体数据集的 Cones / Teddy：真实彩色图 + 结构光测得的视差真值' }],
        ppt: 'chp2 p3–p12',
      },
      {
        id: 'camera',
        no: '2.2',
        title: '照相机成像模型',
        en: 'Thin-Lens Camera',
        lead: '物距、像距与焦距满足薄透镜公式；光圈越大，离开对焦平面的物体越模糊。',
        principle: {
          points: [
            '镜头焦距为 $f$，光圈孔径为 $d$；离镜头距离为 $Z$ 的物体 $P$ 通过透镜成像为 $p$，像距为 $z$。',
            '三者满足 $\\frac{1}{z} + \\frac{1}{Z} = \\frac{1}{f}$：物体越近，像越远离透镜。',
            '当成像平面固定在某一位置时，不在对焦距离上的点会成为一个**弥散圆**，其直径与光圈 $d$ 成正比——这就是景深的来源。',
          ],
          formulas: [
            { tex: '\\frac{1}{z}+\\frac{1}{Z}=\\frac{1}{f}', caption: '薄透镜成像公式' },
            { tex: 'c = d\\cdot\\frac{|z_s - z|}{z}', caption: '成像面位于 $z_s$ 时的弥散圆直径（由相似三角形得到）' },
          ],
        },
        labs: ['ch2-thin-lens'],
        ppt: 'chp2 p13',
      },
      {
        id: 'local-features',
        no: '2.3',
        title: '传统方法：LBP 与 HOG',
        en: 'Hand-crafted Features',
        lead: '传统视觉 = 预处理 → 特征提取与表示 → 机器学习模型。LBP 描述纹理，HOG 统计梯度方向。',
        principle: {
          points: [
            '**LBP（局部二值模式）**只关注中心像素与 8 邻域的明暗关系：邻域值 ≥ 中心记 1，否则记 0，得到 8 位二进制码，共 $2^8=256$ 种模式。',
            '0/1 串中最多含 2 次跳变的称为**均衡模式**（如 01111000），共 **58** 种；其余非均衡模式（如 00110011）在自然图像中很少，被强制归为一类，于是直方图为 59 维。',
            '**HOG（方向梯度直方图）**：先用模板 $[-1,0,1]$ 求水平、垂直梯度；把 180° 分成 9 个区间（0, 20, …, 160），在 8×8 的图像子块内按梯度方向累加梯度幅值。',
            '每 2×2 个子块组成一个块做归一化得 $4\\times 9 = 36$ 维；64×128 的行人窗口有 8×16 个子块、7×15 个块，HOG 描述符长度 $7\\times15\\times36 = 3780$。',
          ],
          formulas: [
            { tex: 'LBP(x_c)=\\sum_{p=0}^{7} s(g_p-g_c)\\,2^{p},\\quad s(u)=\\begin{cases}1,&u\\ge 0\\\\0,&u<0\\end{cases}', caption: 'LBP 编码' },
            { tex: 'g=\\sqrt{g_x^2+g_y^2},\\qquad \\theta = \\arctan\\frac{g_y}{g_x}\\ (\\bmod\\ 180^\\circ)', caption: 'HOG 的梯度幅值与无符号方向' },
          ],
        },
        labs: ['ch2-lbp', 'ch2-hog'],
        specimens: [{ dataset: 'voc', note: 'HOG 行人窗口取自 PASCAL VOC 2012 · 2007_001585 的行人标注框' }],
        ppt: 'chp2 p14–p32',
      },
      {
        id: 'sift',
        no: '2.3',
        title: '尺度不变特征变换 SIFT',
        en: 'SIFT',
        lead: '多尺度空间极值检测 → 关键点方向分配 → 128 维描述符 → 关键点匹配。',
        principle: {
          steps: ['多尺度空间极值检测', '关键点方向分配', '关键点描述符', '关键点匹配'],
          points: [
            'LoG 在不同尺度上检测斑点，但计算量大，通常用**高斯差分 DoG** 近似。',
            '在所有尺度上寻找局部极值：一个点要比同尺度的 8 邻域、上一尺度的 9 个点和下一尺度的 9 个点都大（或都小）。',
            '方向分配：统计关键点邻域的梯度方向直方图（梯度幅值加权、整体高斯加权），取最大值方向及超过 $0.8\\times max$ 的方向作为主方向。',
            '描述符：取 16×16 邻域，分成 16 个 4×4 子块，每块 8 个方向区间，共 $4\\times4\\times8=128$ 维，并旋转到主方向以获得旋转不变性。',
            '匹配：最近邻距离与次近邻距离之比小于阈值（Lowe ratio test）才接受，用于图像配准与拼接。',
          ],
          formulas: [
            { tex: 'D(x,y,\\sigma) = \\big(G(x,y,k\\sigma)-G(x,y,\\sigma)\\big) * I(x,y)', caption: '高斯差分 DoG' },
            { tex: '\\frac{\\lVert d - d_{1}\\rVert}{\\lVert d - d_{2}\\rVert} < r', caption: '最近邻 / 次近邻距离比检验' },
          ],
        },
        labs: ['ch2-sift'],
        ppt: 'chp2 p17–p27',
      },
      {
        id: 'stitching',
        no: '实例',
        title: '图像拼接：齐次变换与 RANSAC',
        en: 'Image Stitching',
        lead: '齐次坐标把平移也写成矩阵乘法；用 SIFT 匹配点求射影变换，RANSAC 剔除误匹配。',
        principle: {
          points: [
            '旋转、缩放、对称都是线性变换，但平移 $\\mathbf p\'=\\mathbf p+\\mathbf t$ 不是。引入**齐次坐标** $(x, y, 1)^T$ 后，平移也能写成 3×3 矩阵乘法。',
            '仿射变换有 6 个自由度（最后一行为 0 0 1），射影变换（单应矩阵）有 8 个自由度。',
            '每对匹配点给出 2 个方程；$n$ 对点堆叠成 $A\\mathbf t=\\mathbf 0$，在 $\\lVert\\mathbf t\\rVert=1$ 约束下最小化 $\\lVert A\\mathbf t\\rVert^2$（SVD 最小奇异值对应的向量）。',
            '**RANSAC**：随机选最少的 $s=4$ 对点拟合模型 → 统计误差小于阈值的内点 → 重复 $N$ 次 → 取内点最多的模型。',
            '融合：把变换后的图像叠加，重叠区域的像素取平均。',
          ],
          formulas: [
            {
              tex: '\\begin{bmatrix}x\'\\\\y\'\\\\1\\end{bmatrix}\\sim\\begin{bmatrix}a&b&c\\\\d&e&f\\\\g&h&i\\end{bmatrix}\\begin{bmatrix}x\\\\y\\\\1\\end{bmatrix},\\quad x\'=\\frac{ax+by+c}{gx+hy+i},\\; y\'=\\frac{dx+ey+f}{gx+hy+i}',
              caption: '射影变换（单应矩阵）',
            },
            {
              tex: '\\begin{bmatrix}x&y&1&0&0&0&-x\'x&-x\'y&-x\'\\\\0&0&0&x&y&1&-y\'x&-y\'y&-y\'\\end{bmatrix}\\mathbf t=\\mathbf 0,\\qquad \\min_{\\mathbf t}\\lVert A\\mathbf t\\rVert^2\\ \\text{s.t.}\\ \\lVert\\mathbf t\\rVert=1',
              caption: '每对匹配点贡献两行，DLT 求解',
            },
            { tex: 'N = \\frac{\\log(1-p)}{\\log\\big(1-(1-\\varepsilon)^s\\big)}', caption: '以概率 p 至少抽到一次全内点样本所需的迭代次数（ε 为外点率）' },
          ],
        },
        labs: ['ch2-transform', 'ch2-stitch'],
        ppt: '实例·图像拼接 p3–p17',
      },
      {
        id: 'deep-basics',
        no: '2.4',
        title: '深度学习基本操作：卷积与池化',
        en: 'Convolution & Pooling',
        lead: '卷积在局部窗口内做加权求和；池化在不重叠的窗口里取最大或平均，降低特征维度。',
        principle: {
          points: [
            '卷积：选取与卷积模板同样大小的区域，计算 $r_{ij}=\\sum_{k,l} i_{kl} f_{kl}$，再取下一个区域，直到处理完整幅图像。',
            'RGB 彩色图像：对三个通道分别卷积，再按 $o=\\sum_i w_i x_i + b$ 合成最终结果。',
            '池化的目的是降低特征空间的维度，常见最大池化与平均池化；每一步池化取的区域之间**没有交集**。',
          ],
          formulas: [
            { tex: 'r_{ij}=\\sum_{k,l} i_{kl}\\, f_{kl}', caption: '卷积（$i_{kl}$ 为图像区域像素，$f_{kl}$ 为模板值）' },
            { tex: 'o_{\\text{size}} = \\left\\lfloor\\frac{n+2p-k}{s}\\right\\rfloor+1', caption: '输出尺寸（n 输入、k 核、p 填充、s 步长）' },
          ],
        },
        labs: ['ch2-conv-pool'],
        ppt: 'chp2 p33–p36',
      },
    ],
  },

  /* ===================================================================== CH.3 */
  {
    id: 'ch3',
    no: 3,
    title: '图像分类',
    short: '分类',
    en: 'Image Classification',
    tagline: '从“词袋”到卷积神经网络',
    summary:
      '学习标注图像与标签之间的对应关系，对未标注图像自动标注。本章对比两条路线：词袋表示 + SVM 的手工特征流程，以及 LeNet、AlexNet 到 ResNet、ViT 的端到端深度网络。',
    accent: 'signal',
    ppt: 'chp3 · 30 页',
    sections: [
      {
        id: 'granularity',
        no: '3.1',
        title: '分类的三种粒度',
        en: 'Granularity',
        lead: '类别级 → 子类别级（细粒度）→ 实例级：类间差异越来越小，识别越来越难。',
        principle: {
          points: [
            '**类别级**：类间差别大、类内差别相对小，如 ImageNet 中的“教堂”与“垃圾车”。',
            '**子类别级（细粒度识别）**：类别标签都从属于同一个更大的类别（如猫的不同品种、鸟类、交通标识），类间差别更小。',
            '**实例级**：对物理世界中的个体分类，例如人脸识别——判断两张脸是不是同一个人。',
            '发展脉络：LeNet-5（1998, MNIST 上 99%+）→ PASCAL VOC（2005–2012，词袋模型是基本框架）→ ILSVRC / ImageNet（1400 多万幅、2 万多类）→ AlexNet（2012，top-5 错误率 16.4%）→ VGG、GoogLeNet（2014）→ ResNet（2015）。',
          ],
        },
        labs: ['ch3-granularity'],
        specimens: [
          { dataset: 'imagenet', note: '类别级样本：Imagenette（ImageNet 的 10 个类别子集）' },
          { dataset: 'oxford-pets', note: '子类别级样本：Oxford-IIIT Pet 中外观相近的猫品种' },
          { dataset: 'lfw', note: '实例级样本：LFW 同一人物的不同照片' },
        ],
        ppt: 'chp3 p4–p9',
      },
      {
        id: 'bow',
        no: '3.2',
        title: '基于词袋的图像分类',
        en: 'Bag of Visual Words',
        lead: '不考虑顺序，只统计“词”出现的频率：文本中的词袋，迁移到图像就是视觉单词直方图。',
        principle: {
          steps: ['特征提取（dense SIFT / HOG）', '多特征融合', 'K-Means 构造词典', '图像量化为直方图', 'SVM 分类'],
          points: [
            '词袋模型源自自然语言处理：不考虑语法和词序，只把文本表示成以单词为容器（bin）的直方图。',
            '图像中，局部特征（如 denseSIFT）就是“单词”；对所有训练特征做 **K-Means**，聚类中心组成**视觉词典**。',
            '每个局部特征量化为最相似的词典项，统计出现次数，每幅图像都表示成词典的直方图。',
            '多特征融合：**早期融合**把多种特征向量拼接；**后期融合**把多个分类器的判别结果加权组合。',
            '最后用 **SVM** $f = \\mathbf w^T\\mathbf x + b$ 在两类之间保留最大间隔，得到最优分离超平面。',
          ],
          formulas: [
            { tex: 'J=\\sum_{k=1}^{K}\\sum_{\\mathbf x_i\\in C_k}\\lVert\\mathbf x_i-\\boldsymbol\\mu_k\\rVert^2', caption: 'K-Means 的目标：最小化簇内平方误差' },
            { tex: '\\min_{\\mathbf w,b}\\ \\tfrac12\\lVert\\mathbf w\\rVert^2\\quad \\text{s.t.}\\ y_i(\\mathbf w^T\\mathbf x_i+b)\\ge 1', caption: '线性 SVM：最大化间隔 $2/\\lVert\\mathbf w\\rVert$' },
          ],
        },
        labs: ['ch3-text-bow', 'ch3-bow-pipeline'],
        specimens: [{ dataset: 'scene7', note: '上机 3 的 7 类场景数据集（807 训练 / 210 测试）' }],
        ppt: 'chp3 p10–p19',
      },
      {
        id: 'cnn',
        no: '3.4',
        title: '基于深度学习的图像分类',
        en: 'Deep Classification',
        lead: '端到端地由多层网络直接提取特征，再由全连接层分类。从 LeNet-5 到 ResNet，再到 ViT。',
        principle: {
          points: [
            '**LeNet-5**：2 个卷积池化层 + 3 个全连接层；本站的实现与上机 3 的 Keras 结构一致：Conv(6,5×5,same,tanh) → AvgPool → Conv(16,5×5) → AvgPool → FC120 → FC84 → FC10。',
            '**AlexNet**（2012）：5 个卷积层 + 3 个全连接层，输入 224；参数约为 LeNet 的 10 倍、计算量约 260 倍；ReLU、Dropout、数据增强是关键训练技巧；第一层用 11×11 大卷积核。',
            '**VGG**：堆叠 3×3 小卷积核加深网络。**GoogLeNet / Inception**：并行多尺度卷积，用 1×1 卷积降维，去掉全连接层、使用平均池化。',
            '**ResNet**：残差连接 $\\mathbf y = F(\\mathbf x) + \\mathbf x$，让上百层的网络可以训练。',
            '当前代表模型：CNN 系列（ResNet、EfficientNet、ConvNeXt、MobileNet）、Transformer 系列（ViT、Swin、DeiT），以及混合架构（CoAtNet 等）。',
          ],
          formulas: [
            { tex: 'p_k=\\frac{e^{z_k}}{\\sum_j e^{z_j}},\\qquad \\mathcal L=-\\sum_k y_k\\log p_k', caption: 'Softmax 与交叉熵损失' },
            { tex: '\\mathbf y = F(\\mathbf x,\\{W_i\\}) + \\mathbf x', caption: 'ResNet 残差块' },
          ],
        },
        labs: ['ch3-lenet', 'ch3-arch'],
        specimens: [{ dataset: 'mnist', note: 'LeNet-5 在 MNIST 官方 6 万训练集上训练，在 1 万测试集上评估' }],
        ppt: 'chp3 p20–p30',
      },
    ],
  },

  /* ===================================================================== CH.4 */
  {
    id: 'ch4',
    no: 4,
    title: '图像语义分割',
    short: '分割',
    en: 'Semantic Segmentation',
    tagline: '把每一个像素分配给一个类别',
    summary:
      '根据灰度、颜色、纹理和形状把图像划分为互不交迭的区域，并给每类像素加上语义标签（密集预测）。从聚类、边缘、区域等传统方法，到 FCN、U-Net、DeepLab 等深度方法。',
    accent: 'jade',
    ppt: 'chp4 · 66 页',
    sections: [
      {
        id: 'seg-overview',
        no: '4.1',
        title: '语义分割 vs 实例分割',
        en: 'Overview',
        lead: '语义分割只区分类别；实例分割还要区分同一类别的不同个体。',
        principle: {
          points: [
            '图像分割把图像中的每个像素分配到一个类别或对象，把理解从“像素级”提升到“区域级 / 对象级”。',
            '给分割结果的每类像素加上语义标签、用不同颜色表示不同类别，即为**语义分割**，又称图像语义标注、像素语义标注，也叫**密集预测**（dense prediction）。',
            '**实例分割**不仅区分类别，还区分同一类别的不同个体。',
          ],
        },
        labs: ['ch4-seg-tasks'],
        specimens: [
          { dataset: 'voc', note: 'VOC 2012 SegmentationClass（语义）与 SegmentationObject（实例）真值' },
          { dataset: 'stanford-bg', note: 'Stanford Background：8 类户外场景的逐像素标注' },
        ],
        ppt: 'chp4 p4–p6',
      },
      {
        id: 'clustering',
        no: '4.2',
        title: '基于聚类的分割：K-Means · Mean Shift · SLIC',
        en: 'Clustering',
        lead: '把像素看成特征空间中的点：初始化一个粗糙聚类，再迭代地把相似像素归到一起。',
        principle: {
          steps: ['初始化 K 个簇中心', '分配到最近中心', '更新为簇内均值', '重复直到收敛'],
          points: [
            '**K-Means** 以 RGB 值为特征时，分割结果会出现离散的点；在特征中纳入像素坐标 $(x,y)$ 后区域更连贯。优点是可收敛；缺点是 K 无明确选取准则、每次迭代遍历所有样本、只适合凸形分布。',
            '**Mean Shift** 是基于核密度估计的爬山算法：每个像素在“颜色 + 空间”特征空间中沿密度梯度方向迭代漂移，收敛到同一模点的像素归为一类，**不需要预先指定聚类数**，但带宽 $h$ 的选择影响很大、速度较慢。',
            '**SLIC** 把像素表示为 CIE Lab + XY 的 5 维向量，均匀撒落 K 个种子，步长 $S=\\sqrt{N/K}$；在 3×3 邻域内把种子移到梯度最小处；只在种子周围 $2S\\times2S$ 范围内计算距离（K-Means 则在全图搜索），生成紧凑、近似均匀的超像素。',
          ],
          formulas: [
            { tex: '\\hat f(\\mathbf x)=\\frac{1}{nh^d}\\sum_{i=1}^{n}K\\!\\left(\\frac{\\mathbf x-\\mathbf x_i}{h}\\right)', caption: '核密度估计' },
            {
              tex: '\\mathbf m_h(\\mathbf x)=\\frac{\\sum_i \\mathbf x_i\\, g\\!\\left(\\lVert\\frac{\\mathbf x-\\mathbf x_i}{h}\\rVert^2\\right)}{\\sum_i g\\!\\left(\\lVert\\frac{\\mathbf x-\\mathbf x_i}{h}\\rVert^2\\right)}-\\mathbf x',
              caption: 'Mean Shift 向量：指向密度增长最快的方向',
            },
            { tex: 'D=\\sqrt{\\left(\\frac{d_c}{m}\\right)^2+\\left(\\frac{d_s}{S}\\right)^2}', caption: 'SLIC 距离：m 越大越重空间、超像素越规则' },
          ],
        },
        labs: ['ch4-kmeans', 'ch4-meanshift', 'ch4-slic'],
        ppt: 'chp4 p7–p22',
      },
      {
        id: 'edges',
        no: '4.3',
        title: '基于边缘的分割：Canny',
        en: 'Edge-based',
        lead: '边缘是一阶导数的极大值处。Canny：高斯平滑 → 梯度 → 非极大值抑制 → 双阈值滞后连接。',
        principle: {
          steps: ['高斯平滑去噪', '计算梯度幅值与方向', '非极大值抑制 NMS', '双阈值滞后连接'],
          points: [
            '数字图像是离散的，一阶微分用差分近似，等价于与模板 $K_x, K_y$ 卷积。常用一阶算子：Roberts、Sobel、Prewitt、Canny；二阶算子：Laplace、Kirsch、LoG。',
            '非极大值抑制：若当前点的边缘强度在沿梯度方向的三个邻域点中最大则保留，否则移除。',
            '滞后阈值：强度 $>T_h$ 为强边缘、$<T_l$ 为非边缘；介于两者之间的点若与强边缘 8 邻域相连则为弱边缘。',
          ],
          formulas: [
            { tex: 'I_x(i,j)=\\frac{I(i+1,j)-I(i-1,j)}{2},\\quad I_y(i,j)=\\frac{I(i,j+1)-I(i,j-1)}{2}', caption: '离散微分' },
            { tex: 'E_s=\\sqrt{I_x^2+I_y^2},\\qquad E_\\theta=\\tan^{-1}\\frac{I_y}{I_x}+\\frac{\\pi}{2}', caption: '边缘强度与边缘方向（与梯度方向垂直）' },
          ],
        },
        labs: ['ch4-canny'],
        ppt: 'chp4 p23–p38',
      },
      {
        id: 'regions',
        no: '4.4',
        title: '基于区域的分割：阈值与分水岭',
        en: 'Region-based',
        lead: '阈值法按灰度把前景背景一分为二；分水岭把图像看作地形，模拟洪水淹没并在汇合处筑坝。',
        principle: {
          points: [
            '阈值法：固定阈值；直方图双峰法（取两峰之间的波谷）；**迭代阈值**（取前景、背景均值的中点反复迭代）；**自适应阈值**（局部对比度不一致时按局部特征分别取阈值）。',
            '**分水岭**：把灰度值看作海拔，每个局部极小值及其影响区域是集水盆；水位上涨、将要溢出处修建堤坝，最终的堤坝就是分水岭。',
            '分水岭的边界闭合、定位好，适合粘连目标；但对噪声敏感、易过分割，通常配合去噪、标记（marker）和区域合并使用。',
          ],
          formulas: [{ tex: 'T_{k+1}=\\frac{\\mu_{\\text{fg}}(T_k)+\\mu_{\\text{bg}}(T_k)}{2}', caption: '迭代阈值：两次阈值相等时停止' }],
        },
        labs: ['ch4-threshold', 'ch4-watershed'],
        ppt: 'chp4 p39–p43',
      },
      {
        id: 'deep-seg',
        no: '4.6',
        title: '基于深度学习的分割：FCN · U-Net · DeepLab',
        en: 'Deep Segmentation',
        lead: '全卷积网络用反卷积把特征图上采样回原图大小；跳跃连接融合浅层细节；空洞卷积在不降分辨率的前提下扩大感受野。',
        principle: {
          points: [
            '**FCN（2014）** 把分类网络的全连接层换成卷积层（如 4096×1×1、1000×1×1），所有层都是卷积层。',
            '5 次卷积池化后分辨率缩小 32 倍，需要**反卷积**上采样；输出尺寸 $o = s(i-1)+k-2p$。',
            '**跳跃层**：把 pool4、pool3 的输出分别做 16 倍、8 倍上采样并与深层结果融合（FCN-32s → 16s → 8s），结合深层全局信息与浅层局部细节。',
            '**U-Net（2015）** 是对称的编码器-解码器，用跳跃连接逐级拼接同分辨率特征。',
            '**DeepLab** 用**空洞卷积**（atrous convolution）避免池化带来的信息损失；v2/v3 的 ASPP 并行使用多个采样率；v3+ 融合 SPP 与编码器-解码器。',
          ],
          formulas: [
            { tex: 'o = s\\,(i-1) + k - 2p', caption: '反卷积（转置卷积）输出尺寸，讲义例：1×(2−1)+3−0 = 4' },
            { tex: 'k_{\\text{eff}} = k + (k-1)(r-1)', caption: '空洞率 r 时 k×k 卷积的等效核大小' },
          ],
        },
        labs: ['ch4-upsample', 'ch4-deepseg'],
        specimens: [{ dataset: 'voc', note: '真实模型输出：torchvision FCN-ResNet50 与 DeepLabV3-ResNet50 在 VOC 2012 图像上的预测，与官方真值对比' }],
        ppt: 'chp4 p44–p63',
      },
    ],
  },

  /* ===================================================================== CH.5 */
  {
    id: 'ch5',
    no: 5,
    title: '目标检测',
    short: '检测',
    en: 'Object Detection',
    tagline: '识别每个目标的类别，并给出它的位置',
    summary:
      '目标检测输出 ⟨类别 c, 包围盒 b⟩。本章从 IoU、锚框、NMS 等基石出发，经过滑动窗口、选择性搜索、Viola-Jones、DPM 等手工特征方法，到 R-CNN 系列两阶段检测器和 YOLO 单阶段检测器。',
    accent: 'signal',
    ppt: 'chp5 · 112 页',
    sections: [
      {
        id: 'basics',
        no: '5.1',
        title: '检测基石：边界框 · 锚框 · IoU · NMS',
        en: 'Building Blocks',
        lead: '用边界框表示位置，用锚框作为候选区域，用 IoU 衡量重合程度，用 NMS 去除重复检测。',
        principle: {
          points: [
            '边界框两种格式：**xyxy** $(x_1,y_1,x_2,y_2)$ 为左上、右下角；**xywh** $(x,y,w,h)$ 为中心点与宽高。',
            '**锚框**是人为设定大小和形状、以图像上某点为中心画出的假想框，被当成候选区域，模型预测其是否包含物体。',
            'Faster R-CNN 为锚框分配标签：与某个 GT 的 IoU 最高、或 IoU > 0.7 的为**正样本**；与所有 GT 的 IoU < 0.3 的为**负样本**；其余忽略。',
            '**NMS**：选出某一类别得分最高的框，丢弃与它 IoU 大于阈值的框，再在剩余框中重复。',
          ],
          formulas: [
            { tex: '\\mathrm{IoU}(A,B)=\\frac{|A\\cap B|}{|A\\cup B|}', caption: '交并比' },
            { tex: 'v_x=\\frac{b_x-r_x}{r_w},\\ v_y=\\frac{b_y-r_y}{r_h},\\ v_w=\\log\\frac{b_w}{r_w},\\ v_h=\\log\\frac{b_h}{r_h}', caption: '包围盒回归的目标偏移量（R-CNN）' },
          ],
        },
        labs: ['ch5-iou-anchor', 'ch5-nms'],
        specimens: [
          { dataset: 'voc', note: 'GT 包围盒来自 VOC 2012 官方 XML 标注' },
          { dataset: 'wider-face', note: 'NMS 的候选框是 RetinaFace 在 WIDER FACE 验证图像上的真实原始输出' },
        ],
        ppt: 'chp5 p4–p10, p64',
      },
      {
        id: 'classic',
        no: '5.2',
        title: '手工特征检测：滑动窗口 · 选择性搜索 · Viola-Jones · DPM',
        en: 'Hand-crafted Detectors',
        lead: '特征设计（Haar / HOG / LBP）＋ 分类器（AdaBoost / SVM）＋ 候选区域生成（滑窗 / 选择性搜索）。',
        principle: {
          points: [
            '**滑动窗口**：假设目标可能出现在任意位置，固定尺寸窗口按步长 $s$ 逐行逐列滑动，截取 $P(x,y)=I[y:y+h,\\,x:x+w]$ 送入分类器；方法简单但子窗口成千上万，计算量极大。',
            '**选择性搜索**：先用基于图的分割得到几百到几千个小区域，按颜色、纹理、尺寸、形状契合度的加权相似度**层次合并**，每次合并产生的外接矩形都是候选框。',
            '**Viola-Jones**：Haar-like 特征（白区像素和减黑区像素和）＋ **积分图**（任意矩形和只需 4 次查表）＋ **AdaBoost**（每个特征是一个弱分类器）＋ **级联**（浅层用很少特征拒绝 50% 以上的非人脸窗口）。',
            '**DPM**：根滤波器捕捉整体轮廓，部件滤波器在 2 倍分辨率上捕捉细节，并带形变代价；用 Latent SVM 在部件位置未知时训练。',
          ],
          formulas: [
            { tex: 'ii(x,y)=\\sum_{x\'\\le x,\\ y\'\\le y} i(x\',y\')', caption: '积分图' },
            { tex: '\\sum_{\\text{rect}} = ii(D) - ii(B) - ii(C) + ii(A)', caption: '任意矩形区域和：四次查表、三次加减' },
            {
              tex: '\\text{score}(p_0)=F_0\\cdot\\phi(p_0)+\\sum_{i=1}^{n}\\max_{p_i}\\big[F_i\\cdot\\phi(p_i)-\\mathbf d_i\\cdot\\phi_d(dx_i,dy_i)\\big]+b',
              caption: 'DPM：根滤波器得分 + 各部件最佳位置得分（减形变代价）+ 偏移量',
            },
          ],
        },
        labs: ['ch5-sliding', 'ch5-selective', 'ch5-viola-jones', 'ch5-dpm'],
        specimens: [{ dataset: 'gti-kitti', note: '滑窗分类器在上机 6 练习 1 的 GTI / KITTI 车辆与非车辆样本（17,760 张）上训练' }],
        ppt: 'chp5 p11–p38',
      },
      {
        id: 'two-stage',
        no: '5.3.1',
        title: '两阶段检测：R-CNN → Fast → Faster → Mask R-CNN',
        en: 'Two-stage Detectors',
        lead: '先产生候选区域，再对每个区域分类与回归。演进的主线是“共享计算”和“端到端”。',
        principle: {
          points: [
            '**R-CNN**：选择性搜索提取 1000~2000 个候选区域 → CNN 分别提特征 → SVM 分类 → 包围盒回归。问题：每个区域单独过主干网络、重叠区域重复计算、多段训练。',
            '**Fast R-CNN**：整图只过一次主干网络，用 **RoI Pooling** 把不同大小的候选区域映射成固定尺寸特征，分类与回归一起训练。',
            '**Faster R-CNN**：用 **RPN** 在特征图上基于锚框生成候选区域，替代选择性搜索。',
            '**Mask R-CNN**：增加掩码分支（小型 FCN），并用 **RoIAlign**（双线性插值，无量化）取代 RoIPool（两次取整，约 0–1 像素错位）；COCO 上 AP 提升约 1.5%–3%，小目标提升尤为明显。',
          ],
        },
        labs: ['ch5-rcnn', 'ch5-roi'],
        ppt: 'chp5 p39–p71',
      },
      {
        id: 'one-stage',
        no: '5.3.2',
        title: '单阶段检测：YOLO',
        en: 'YOLO',
        lead: '把检测当作单一回归问题：448×448 输入 → 7×7×30 输出，一次前向传播同时得到位置和类别。',
        principle: {
          points: [
            '把图像划分为 $S\\times S=7\\times7$ 个 grid cell；物体中心落在哪个 cell，就由哪个 cell 负责预测它。',
            '每个 cell 预测 $B=2$ 个边界框，每个框 5 个值 $(x,y,w,h,c)$：$x,y$ 是相对该 cell 左上角的中心坐标，$w,h$ 相对整幅图像归一化，置信度 $c=\\Pr(\\text{obj})\\times\\mathrm{IoU}$。',
            '每个 cell 还预测 $C=20$ 个类别的条件概率（对 cell 而非对边界框），因此输出维度为 $7\\times7\\times(2\\times5+20)=7\\times7\\times30$。',
            '优势：速度快（45 FPS，Fast YOLO 155 FPS），基于全图推理；缺点：定位精度不够高、小物体表现差、可检测的物体数量有限。',
          ],
          formulas: [
            { tex: 'S\\times S\\times(B\\cdot 5 + C) = 7\\times 7\\times 30', caption: 'YOLOv1 输出张量' },
            {
              tex: '\\lambda_{\\text{coord}}\\sum_{i=0}^{S^2}\\sum_{j=0}^{B}\\mathbb 1_{ij}^{\\text{obj}}\\Big[(x_i-\\hat x_i)^2+(y_i-\\hat y_i)^2+(\\sqrt{w_i}-\\sqrt{\\hat w_i})^2+(\\sqrt{h_i}-\\sqrt{\\hat h_i})^2\\Big]+\\sum\\mathbb 1_{ij}^{\\text{obj}}(C_i-\\hat C_i)^2+\\lambda_{\\text{noobj}}\\sum\\mathbb 1_{ij}^{\\text{noobj}}(C_i-\\hat C_i)^2+\\sum_{i}\\mathbb 1_i^{\\text{obj}}\\sum_{c}(p_i(c)-\\hat p_i(c))^2',
              caption: '坐标损失 + 置信度损失 + 类别损失',
            },
          ],
        },
        labs: ['ch5-yolo'],
        specimens: [{ dataset: 'voc', note: 'YOLOv1 的 20 个类别正是 PASCAL VOC 的 20 类' }],
        ppt: 'chp5 p72–p114',
      },
    ],
  },

  /* ===================================================================== CH.6 */
  {
    id: 'ch6',
    no: 6,
    title: '识别技术',
    short: '识别',
    en: 'Recognition',
    tagline: '从视觉信号到“是谁”的判断',
    summary:
      '识别是一大类“从视觉信号到语义判断”的问题。本章聚焦生物特征识别：指纹、虹膜与人脸——从图像采集、增强、特征提取到匹配与决策（FAR / FRR / EER）。',
    accent: 'jade',
    ppt: 'chp6 · 76 页',
    sections: [
      {
        id: 'recognition',
        no: '6.1',
        title: '识别问题的三个关键要素',
        en: 'What is Recognition',
        lead: '视觉单元是什么？语义空间是什么？决策方式是什么？',
        principle: {
          points: [
            '**视觉单元**：整图级（分类）、区域级（检测中的分类）、像素级（语义分割）、实例级（人脸验证）、序列级（动作识别）、跨模态（图文检索）。',
            '**语义空间**：闭集分类、开集识别、验证 / 匹配、检索、属性 / 细粒度识别。',
            '**决策方式**：分类决策（输出类别概率）、度量学习（嵌入空间中用距离判断相似性）、结构化预测（框、掩码、关键点）、生成式 / 多模态对齐（如 CLIP）。',
          ],
        },
        labs: ['ch6-units'],
        ppt: 'chp6 p4–p7',
      },
      {
        id: 'biometrics',
        no: '6.2',
        title: '生物特征识别',
        en: 'Biometrics',
        lead: '用人体固有的生理特征或行为特征鉴定身份：随身携带、不易遗忘丢失、难以伪造。',
        principle: {
          points: [
            '传统身份识别依靠标识物品或特定知识，存在物品丢失或被伪造、密码遗忘或被窃取等缺点。',
            '生理特征（指纹、虹膜、人脸、掌形……）与生俱来；行为特征（笔迹、语音、步态）是后天习惯形成。',
            '工作模式：**注册**（采集模板入库）→ **验证**（1:1，是不是声称的那个人）→ **辨识**（1:N，库里是谁）。',
          ],
        },
        labs: ['ch6-biometric-matrix'],
        ppt: 'chp6 p8–p12',
      },
      {
        id: 'fingerprint',
        no: '6.3',
        title: '指纹识别',
        en: 'Fingerprint',
        lead: '采集 → Gabor 增强 → 三级特征提取 → 细节点匹配。',
        principle: {
          points: [
            '手机指纹传感器三大类型：**电容式**（脊、谷与传感器的电容差，功耗低、成本低）、**光学式**（屏下拍摄指纹反射光的 2D 图像）、**超声波式**（超声回波构建 3D 指纹，湿手油污下更可靠）。',
            'Hong 等（1998）的 **Gabor 滤波增强**：沿局部脊线方向、按局部脊线频率滤波，显著提高信噪比。',
            '**第一级特征**：脊线方向场、脊线频率；**第二级特征**：脊线结束点和分叉点（细节点）；**第三级特征**：脊线宽度、形状、汗孔等细节属性。',
            '匹配：细节点匹配（最近邻、贪心、迭代最近点）或稠密表示（欧氏距离、相关系数、汉明距离）；深度学习方法如 FingerNet 把传统流程转化为卷积网络。',
          ],
          formulas: [
            {
              tex: 'G(x,y;\\theta,f)=\\exp\\!\\Big\\{-\\frac12\\Big[\\frac{x_\\theta^2}{\\sigma_x^2}+\\frac{y_\\theta^2}{\\sigma_y^2}\\Big]\\Big\\}\\cos(2\\pi f x_\\theta)',
              caption: '偶对称 Gabor 滤波器（$x_\\theta$ 沿脊线法向）',
            },
            { tex: 'CN=\\frac12\\sum_{i=1}^{8}|P_i-P_{i+1}|', caption: '交叉数：CN=1 为端点，CN=3 为分叉点' },
          ],
        },
        labs: ['ch6-fp-sensors', 'ch6-fp-enhance'],
        specimens: [{ dataset: 'fvc', note: 'FVC2000 / FVC2004 竞赛的 B 组公开数据，涵盖光学、电容、热敏三种传感器' }],
        ppt: 'chp6 p13–p28',
      },
      {
        id: 'iris',
        no: '6.4',
        title: '虹膜识别',
        en: 'Iris',
        lead: '定位 → Rubber-Sheet 归一化 → Gabor 相位编码 → 加权海明距离 → 阈值决策。',
        principle: {
          steps: ['消噪', '虹膜定位', '归一化 + 噪声模板', '图像增强', 'Gabor 特征编码', '加权海明距离匹配', '阈值决策'],
          points: [
            '虹膜是瞳孔与巩膜之间的环状区域（直径约 11 mm），隐窝、褶皱、色素斑等纹理由胚胎发育的随机因素决定，**同卵双胞胎、同一人的左右眼虹膜都不相同**。',
            '定位：粗定位 → 内边缘精定位 → 外边缘定位 → 眼睑定位。',
            '**Rubber-Sheet 模型**把环形虹膜映射到固定大小的矩形 $I(x(r,\\theta),y(r,\\theta))\\to I(r,\\theta)$，同时生成屏蔽眼睑、睫毛、光斑的噪声模板，并用直方图均衡化增强。',
            '用一族不同频率和方向的 Gabor 滤波器提取纹理；对选中尺度的响应按相位所在象限编码为 2 位。',
            '匹配用**加权海明距离**；决策时设定阈值区分“同类匹配”与“异类匹配”：画出 ROC 曲线，找到 FAR = FRR 的 EER 点对应的阈值。',
          ],
          formulas: [
            { tex: '\\begin{aligned}x(r,\\theta)&=(1-r)\\,x_p(\\theta)+r\\,x_i(\\theta)\\\\ y(r,\\theta)&=(1-r)\\,y_p(\\theta)+r\\,y_i(\\theta)\\end{aligned}', caption: 'Rubber-Sheet：在瞳孔边界与虹膜外边界之间线性插值' },
            {
              tex: 'wh(A,B)=\\frac{\\sum_{i=1}^{L}\\beta_i\\sum_{j}\\big[A_M(j)\\cap B_M(j)\\cap\\big(A(j)\\oplus B(j)\\big)\\big]}{\\sum_{i=1}^{L}\\beta_i\\sum_{j}A_M(j)\\cap B_M(j)}',
              caption: '加权海明距离（$A_M,B_M$ 为噪声模板，$\\beta_i$ 为第 i 个区域的权重）',
            },
          ],
        },
        labs: ['ch6-iris-sheet', 'ch6-iris-roc'],
        specimens: [{ dataset: 'casia-iris', note: 'CASIA-Iris-Interval：中科院自动化所采集的近红外虹膜图像' }],
        ppt: 'chp6 p29–p40',
      },
      {
        id: 'face',
        no: '6.5',
        title: '人脸识别：检测 · 对齐 · 嵌入 · 度量',
        en: 'Face Recognition',
        lead: '五代方法：几何特征 → 相关匹配 → 子空间 → 局部特征 → 深度学习；RetinaFace 检测，FaceNet / ArcFace 度量。',
        principle: {
          points: [
            '方法演进：**几何特征**（关键点距离与角度）→ **相关匹配**（模板匹配、等强度线）→ **子空间**（PCA 的 Eigenfaces、LDA 的 Fisherfaces、ICA）→ **局部特征**（LBP、Gabor、SIFT）→ **深度学习**（DeepFace 97.35%、FaceNet 99.63%、ArcFace）。',
            '人脸检测三阶段：Viola-Jones（2001）→ DPM 与 CNN 级联（MTCNN）→ 单阶段 + 特征金字塔（**RetinaFace**，CVPR 2020，同时输出人脸框与 5 个关键点，WIDER FACE Hard AP 88.16%）。',
            '**基于 LBP 的人脸识别**：对齐归一化 → 分块 LBP 编码（均衡模式 58 种）→ 直方图拼接 → 卡方距离。',
            '**FaceNet**：把人脸映射到欧氏空间并做 L2 标准化，用 **三元组损失** 拉近锚点与正样本、推远负样本。',
            '**ArcFace**：特征与权重都 L2 归一化到超球面，在目标角度上加角度间隔 $m$，再乘缩放因子 $s$ 做 Softmax，显式地压缩类内、拉大类间。',
          ],
          formulas: [
            { tex: '\\hat{\\mathbf x}=\\frac{\\mathbf x}{\\lVert\\mathbf x\\rVert_2},\\qquad \\lVert\\mathbf x\\rVert_2=\\sqrt{\\textstyle\\sum_i x_i^2}', caption: 'L2 标准化' },
            {
              tex: '\\mathcal L=\\sum_i\\Big[\\lVert f(x_i^a)-f(x_i^p)\\rVert_2^2-\\lVert f(x_i^a)-f(x_i^n)\\rVert_2^2+\\alpha\\Big]_+',
              caption: 'Triplet Loss（α 为间隔）',
            },
            {
              tex: '\\mathcal L=-\\log\\frac{e^{s\\cos(\\theta_{y_i}+m)}}{e^{s\\cos(\\theta_{y_i}+m)}+\\sum_{j\\ne y_i}e^{s\\cos\\theta_j}}',
              caption: 'ArcFace：加性角度间隔损失',
            },
            { tex: '\\chi^2(S,M)=\\sum_{i}\\frac{(S_i-M_i)^2}{S_i+M_i}', caption: 'LBP 直方图的卡方距离' },
          ],
        },
        labs: ['ch6-face-eras', 'ch6-lbp-face', 'ch6-retinaface', 'ch6-facenet', 'ch6-arcface'],
        specimens: [
          { dataset: 'wider-face', note: 'RetinaFace 检测：WIDER FACE 验证集图像及官方标注' },
          { dataset: 'lfw', note: 'FaceNet 嵌入：LFW 中 17 位人物的 130 张人脸' },
        ],
        ppt: 'chp6 p41–p76',
      },
    ],
  },
]

export const PREVIEWS: PreviewChapter[] = [
  {
    no: 7,
    title: '运动物体跟踪',
    en: 'Object Tracking',
    topics: ['光流与特征点跟踪', '相关滤波跟踪', '多目标跟踪（检测 + 关联）'],
    blurb: '在视频序列中持续定位同一目标：把第 5 章的检测器与时间维度上的关联结合起来。',
  },
  {
    no: 8,
    title: '多目视觉',
    en: 'Multi-view Geometry',
    topics: ['相机标定（张正友法）', '对极几何与立体匹配', '三维重建与 SLAM'],
    blurb: '从两幅以上图像恢复三维结构：第 2 章的 RGB-D 与点云将在这里由视差计算得到。',
  },
  {
    no: 9,
    title: '视觉问答',
    en: 'Visual Question Answering',
    topics: ['图像描述与图文对齐（CLIP）', '视觉问答 VQA', '视觉语言大模型'],
    blurb: '视觉与语言的多模态融合：让模型“看图说话”，并回答关于图像内容的问题。',
  },
]

export function getChapter(id: string | undefined): ChapterMeta | undefined {
  return CHAPTERS.find((c) => c.id === id)
}

export const HALL_IDS: ChapterId[] = ['ch2', 'ch3', 'ch4', 'ch5', 'ch6']
