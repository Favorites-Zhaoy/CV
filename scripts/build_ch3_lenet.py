"""Train the course's LeNet-5 on real MNIST and export weights for an in-browser forward pass.

Architecture copied from the course lab (10.29/lenet/run_experiments.py, Keras):
  Input 28x28x1 -> Conv(6,5x5,same,tanh) -> AvgPool2 -> Conv(16,5x5,valid,tanh) -> AvgPool2
  -> Flatten(400) -> Dense120 tanh -> Dense84 tanh -> Dense10 softmax
Data: official MNIST idx files (torchvision mirror). Exports
  public/assets/ch3/lenet.bin   float32 weights, little endian, concatenated
  public/assets/ch3/lenet.json  layer table + offsets + training history + test metrics
  public/assets/ch3/mnist-test-grid.png + mnist-test.json  real test digits for the gallery
"""
from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torchvision import datasets, transforms

from common import CACHE, out_dir, rel_public, save_png, write_json

torch.manual_seed(0)
np.random.seed(0)
OUT = out_dir("ch3")


class LeNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.c1 = nn.Conv2d(1, 6, 5, padding=2)
        self.s2 = nn.AvgPool2d(2)
        self.c3 = nn.Conv2d(6, 16, 5)
        self.s4 = nn.AvgPool2d(2)
        self.f5 = nn.Linear(400, 120)
        self.f6 = nn.Linear(120, 84)
        self.f7 = nn.Linear(84, 10)

    def forward(self, x):
        x = self.s2(torch.tanh(self.c1(x)))
        x = self.s4(torch.tanh(self.c3(x)))
        x = x.flatten(1)  # C,H,W order
        x = torch.tanh(self.f5(x))
        x = torch.tanh(self.f6(x))
        return self.f7(x)


def main():
    tf = transforms.ToTensor()  # [0,1], white digit on black like MNIST
    train = datasets.MNIST(CACHE / "mnist", train=True, download=True, transform=tf)
    test = datasets.MNIST(CACHE / "mnist", train=False, download=True, transform=tf)
    tl = torch.utils.data.DataLoader(train, batch_size=64, shuffle=True)
    vl = torch.utils.data.DataLoader(test, batch_size=1000)

    net = LeNet()
    opt = torch.optim.Adam(net.parameters(), lr=1e-3)
    lossf = nn.CrossEntropyLoss()
    history = []
    for ep in range(1, 7):
        net.train()
        tot, correct, lsum = 0, 0, 0.0
        for x, y in tl:
            opt.zero_grad()
            out = net(x)
            loss = lossf(out, y)
            loss.backward()
            opt.step()
            lsum += loss.item() * len(y)
            correct += (out.argmax(1) == y).sum().item()
            tot += len(y)
        net.eval()
        with torch.no_grad():
            preds, ys = [], []
            tl_sum = 0.0
            for x, y in vl:
                o = net(x)
                tl_sum += lossf(o, y).item() * len(y)
                preds.append(o.argmax(1))
                ys.append(y)
        p = torch.cat(preds).numpy()
        t = torch.cat(ys).numpy()
        acc = float((p == t).mean())
        history.append({"epoch": ep, "trainLoss": lsum / tot, "trainAcc": correct / tot, "testLoss": tl_sum / len(t), "testAcc": acc})
        print(f"epoch {ep}: train {correct / tot:.4f}  test {acc:.4f}")

    conf = np.zeros((10, 10), int)
    for a, b in zip(t, p):
        conf[a, b] += 1

    # ---- weights ----------------------------------------------------------
    layers = []
    blobs = []
    off = 0
    for name, mod in [("c1", net.c1), ("c3", net.c3), ("f5", net.f5), ("f6", net.f6), ("f7", net.f7)]:
        for kind, tensor in [("w", mod.weight), ("b", mod.bias)]:
            arr = tensor.detach().numpy().astype("<f4").ravel()
            layers.append({"name": f"{name}.{kind}", "shape": list(tensor.shape), "offset": off, "length": int(arr.size)})
            blobs.append(arr)
            off += arr.size
    blob = np.concatenate(blobs)
    (OUT / "lenet.bin").write_bytes(blob.tobytes())
    params = int(blob.size)

    # ---- real test digits for the gallery: 12 per class, plus all-time mistakes
    imgs = test.data.numpy()
    labels = test.targets.numpy()
    rng = np.random.default_rng(3)
    picks = []
    for d in range(10):
        idx = np.where(labels == d)[0]
        picks += list(rng.choice(idx, 12, replace=False))
    wrong = np.where(p != t)[0]
    picks += list(rng.choice(wrong, 24, replace=False))
    tiles = Image.new("L", (28 * 12, 28 * ((len(picks) + 11) // 12)))
    meta = []
    for k, i in enumerate(picks):
        tiles.paste(Image.fromarray(imgs[i]), ((k % 12) * 28, (k // 12) * 28))
        meta.append({"index": int(i), "label": int(labels[i]), "pred": int(p[i])})
    save_png(tiles, OUT / "mnist-test-grid.png")
    write_json({"grid": rel_public(OUT / "mnist-test-grid.png"), "tile": 28, "cols": 12, "samples": meta}, OUT / "mnist-test.json")

    write_json(
        {
            "architecture": "Conv(6,5x5,same,tanh)-AvgPool2-Conv(16,5x5,tanh)-AvgPool2-FC120-FC84-FC10",
            "params": params,
            "weights": rel_public(OUT / "lenet.bin"),
            "layers": layers,
            "history": history,
            "testAccuracy": history[-1]["testAcc"],
            "testCount": int(len(t)),
            "confusion": conf.tolist(),
            "optimizer": "Adam lr=1e-3, batch 64, 6 epochs, PyTorch, seed 0",
            "data": "MNIST official train 60k / test 10k",
        },
        OUT / "lenet.json",
        digits=5,
    )
    print("params", params, "bin", (OUT / "lenet.bin").stat().st_size)


if __name__ == "__main__":
    main()
