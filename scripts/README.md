# 资产流水线

把课程素材与公开数据集的**原始文件**转成 `public/assets/` 下的小体积网页资源。脚本不生成任何合成数据：
下载内容原样缓存在 `scripts/_cache/`（已 gitignore），导出的 JSON 记录每个样本的原始文件名。

依赖：Python 3.12，`numpy pillow opencv-python scikit-learn torch torchvision tensorflow pymupdf`。
FaceNet 与 RetinaFace 脚本会引用课程目录中上机 6 的代码与权重（`1126/work/ex3`、`1126/work/ex4`）。

按顺序运行（在 `scripts/` 目录下）：

```bash
python build_ch2.py                      # lena/rice/noise、Middlebury RGB-D、SIFT 匹配
python fetch_voc.py index && python fetch_voc.py files <ids…>   # VOC 2012 原始文件
python fetch_wider.py                    # WIDER FACE val 样本 + 官方标注
python fetch_hf.py lfw cifar10 imagenet iris fvc
python build_ch3_lenet.py                # 训练 LeNet-5（约 5 分钟，CPU）
python build_ch3_bow.py                  # dense SIFT 词袋 + SVM
python build_ch5_vehicle.py              # HOG + 线性 SVM 车辆分类器
python build_ch6_retinaface.py crowd=<img> group=<img> solvay=<img>
python build_ch6_misc.py                 # FVC 指纹、Haar 级联 JSON、WIDER 上的 RetinaFace
python build_ch6_iris.py                 # CASIA 虹膜编码与真实 FAR/FRR/EER
python build_ch6_facenet.py              # LFW 的 FaceNet 嵌入
python build_misc.py ch1 ch2 ch3 ch4 ch4deep ch5
python build_datasets.py                 # 数据集显微镜
```

COCO 与 WIDER FACE 的大压缩包通过 HTTP Range 请求只读取所需成员（见 `common.HttpRangeFile`）。
