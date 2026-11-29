import { ArrowRight, Check, ExternalLink, Microscope } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Loading } from '@/components/common/Figure'
import { GranularityLadder } from '@/components/labs/datasets/GranularityLadder'
import { CifarScope, CocoScope, ImageNetScope, LfwScope, MnistScope, StanfordScope, VocScope, WiderScope } from '@/components/labs/datasets/Microscopes'
import type { DatasetsJson } from '@/components/labs/datasets/types'
import { CHAPTERS } from '@/data/chapters'
import { DATASETS, FEATURED, GRANULARITY_LABEL } from '@/data/datasets'
import { useJson } from '@/lib/hooks'
import type { DatasetId, Granularity } from '@/types/curriculum'

const GRAN: Granularity[] = ['image', 'box', 'pixel', 'instance']
const OTHERS: DatasetId[] = ['gti-kitti', 'casia-iris', 'fvc', 'oxford-pets', 'scene7', 'middlebury']

function DatasetCard({ id, children }: { id: DatasetId; children: ReactNode }) {
  const d = DATASETS[id]
  return (
    <section id={`ds-${id}`} className="card scroll-mt-24 overflow-hidden">
      <header className="grid gap-4 border-b border-line-soft px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[20px] font-semibold text-ink">{d.name}</h3>
            <span className="font-mono text-[12px] text-faint">{d.year}</span>
            {d.granularity.map((g) => (
              <span key={g} className="rounded-full border border-cobalt-line bg-cobalt-soft px-2 py-0.5 text-[11px] text-cobalt">
                {GRANULARITY_LABEL[g].zh}
              </span>
            ))}
          </div>
          <div className="mt-0.5 text-[12.5px] text-muted">
            {d.full} · {d.org}
          </div>
          <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-ink-2">{d.blurb}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-1 self-start text-[12px] lg:min-w-[320px]">
          {[
            ['任务', d.task],
            ['规模', d.scale],
            ['类别', d.classes],
            ['分辨率', d.resolution],
            ['许可', d.license],
            ['使用章节', d.chapters.map((c) => `Ch.${c.slice(2)}`).join(' · ')],
          ].map(([k, v]) => (
            <div key={k} className="col-span-2 grid grid-cols-[56px_minmax(0,1fr)] gap-2 sm:col-span-1">
              <dt className="text-faint">{k}</dt>
              <dd className="text-ink-2">{v}</dd>
            </div>
          ))}
          {d.url && (
            <a href={d.url} target="_blank" rel="noreferrer" className="col-span-2 mt-1 inline-flex items-center gap-1 text-cobalt hover:underline">
              官方主页 <ExternalLink size={12} />
            </a>
          )}
        </dl>
      </header>
      <div className="p-5">{children}</div>
    </section>
  )
}

export default function DatasetsPage() {
  const ds = useJson<DatasetsJson>('assets/datasets/datasets.json')
  const [params] = useSearchParams()
  const focus = params.get('focus')
  useEffect(() => {
    if (!focus || !ds.data) return
    const t = setTimeout(() => document.getElementById(`ds-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250)
    return () => clearTimeout(t)
  }, [focus, ds.data])
  const ladderSample = ds.data?.coco.samples.find((s) => s.id === 406997)

  return (
    <div>
      <section className="grid-paper border-b border-line bg-white">
        <div className="mx-auto max-w-[1320px] px-4 pt-14 pb-10 sm:px-6">
          <div className="eyebrow flex items-center gap-1.5 text-cobalt">
            <Microscope size={13} /> Dataset Microscope
          </div>
          <h1 className="mt-3 text-[40px] leading-tight font-semibold tracking-[-0.02em] text-ink">数据集显微镜</h1>
          <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-ink-2">
            模型能回答什么问题，取决于数据被标注到什么粒度。这里把课程中用到的 8 个经典数据集放在同一张“载物台”上：每一张图、每一个框、每一块掩码都是官方原始标注，统计数字由官方标注文件直接计算。
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1320px] space-y-12 px-4 py-12 sm:px-6">
        <section>
          <div className="mb-4">
            <div className="eyebrow text-faint">Granularity Ladder</div>
            <h2 className="mt-1 text-[22px] font-semibold text-ink">标注粒度阶梯：同一张图，四种标注</h2>
          </div>
          <div className="card p-5">{ladderSample && ds.data ? <GranularityLadder s={ladderSample} skeleton={ds.data.coco.skeleton} /> : <Loading height={360} />}</div>
          <div className="mt-2 font-mono text-[11px] text-faint">MS COCO val2017 · 000000406997（instances_val2017 + person_keypoints_val2017）</div>
        </section>

        <section>
          <div className="mb-4">
            <div className="eyebrow text-faint">Comparison</div>
            <h2 className="mt-1 text-[22px] font-semibold text-ink">8 个数据集横向对比</h2>
          </div>
          <div className="card scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[860px] text-[12.5px]">
              <thead className="bg-[#f6f6f5]">
                <tr className="text-left">
                  <th className="px-4 py-2.5 font-medium text-muted">数据集</th>
                  <th className="px-3 py-2.5 font-medium text-muted">年份</th>
                  <th className="px-3 py-2.5 font-medium text-muted">任务</th>
                  {GRAN.map((g) => (
                    <th key={g} className="px-2 py-2.5 text-center font-medium text-muted">
                      {GRANULARITY_LABEL[g].zh}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 font-medium text-muted">规模</th>
                </tr>
              </thead>
              <tbody>
                {FEATURED.map((id) => {
                  const d = DATASETS[id]
                  return (
                    <tr key={id} className="border-t border-line-soft hover:bg-[#fafafa]">
                      <td className="px-4 py-2">
                        <button type="button" onClick={() => document.getElementById(`ds-${id}`)?.scrollIntoView({ behavior: 'smooth' })} className="font-semibold text-ink hover:text-cobalt">
                          {d.name}
                        </button>
                      </td>
                      <td className="px-3 py-2 font-mono text-muted">{d.year}</td>
                      <td className="px-3 py-2 text-ink-2">{d.task}</td>
                      {GRAN.map((g) => (
                        <td key={g} className="px-2 py-2 text-center">
                          {d.granularity.includes(g) ? <Check size={15} className="mx-auto text-jade" /> : <span className="text-line">—</span>}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-ink-2">{d.scale}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-6">
          <div>
            <div className="eyebrow text-faint">Specimens</div>
            <h2 className="mt-1 text-[22px] font-semibold text-ink">逐一放到显微镜下</h2>
          </div>
          {!ds.data ? (
            <Loading height={400} />
          ) : (
            <>
              <DatasetCard id="mnist">
                <MnistScope d={ds.data.mnist} />
              </DatasetCard>
              <DatasetCard id="cifar10">
                <CifarScope d={ds.data.cifar10} />
              </DatasetCard>
              <DatasetCard id="imagenet">
                <ImageNetScope d={ds.data.imagenet} />
              </DatasetCard>
              <DatasetCard id="voc">
                <VocScope d={ds.data.voc} />
              </DatasetCard>
              <DatasetCard id="coco">
                <CocoScope d={ds.data.coco} />
              </DatasetCard>
              <DatasetCard id="stanford-bg">
                <StanfordScope d={ds.data.stanford_bg} />
              </DatasetCard>
              <DatasetCard id="wider-face">
                <WiderScope d={ds.data.wider} />
              </DatasetCard>
              <DatasetCard id="lfw">
                <LfwScope d={ds.data.lfw} />
              </DatasetCard>
            </>
          )}
        </section>

        <section>
          <div className="mb-4">
            <div className="eyebrow text-faint">More specimens</div>
            <h2 className="mt-1 text-[22px] font-semibold text-ink">章节实验台中用到的其他真实数据</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {OTHERS.map((id) => {
              const d = DATASETS[id]
              const ch = CHAPTERS.find((c) => c.id === d.chapters[0])!
              return (
                <div key={id} id={`ds-${id}`} className="card scroll-mt-24 p-4">
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold text-ink">{d.name}</span>
                    <span className="font-mono text-[11px] text-faint">{d.year}</span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-muted">{d.org}</div>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-ink-2">{d.blurb}</p>
                  <div className="mt-2 text-[12px] text-muted">
                    {d.scale} · {d.resolution}
                  </div>
                  <Link to={`/chapter/${ch.id}`} className="mt-3 inline-flex items-center gap-1 text-[12.5px] text-cobalt hover:underline">
                    在第 {ch.no} 章中查看 <ArrowRight size={13} />
                  </Link>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
