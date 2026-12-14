import { ArrowUpRight, ExternalLink } from "lucide-react";
import { SPACECRAFT, type SpacecraftRecord } from "@/data/spacecraft";
import {
  type EntrySource,
  type PageId,
  buildPageHref,
} from "@/lib/navigation";

interface ColophonPageProps {
  entrySource: EntrySource;
  onNavigate: (page: PageId, opts?: { target?: string | null }) => void;
  onInspectCraft: (craft: SpacecraftRecord) => void;
}

export function ColophonPage({
  entrySource,
  onNavigate,
  onInspectCraft,
}: ColophonPageProps) {
  const photoCount = SPACECRAFT.filter((c) => c.imageKind === "photo").length;
  const modelCount = SPACECRAFT.filter(
    (c) => c.imageKind === "model-photo"
  ).length;
  const illusCount = SPACECRAFT.filter(
    (c) => c.imageKind === "illustration"
  ).length;

  const makeNavClick =
    (page: PageId, opts?: { target?: string | null }) =>
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.defaultPrevented
      ) {
        return;
      }
      e.preventDefault();
      onNavigate(page, opts);
    };

  return (
    <section
      id="colophon"
      data-testid="colophon-page"
      className="relative flex-1 bg-[#08090C] py-6 sm:py-9 lg:py-10"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-7 lg:px-12">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-[#F4F0E8]/10 pb-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-medium tracking-[0.02em] text-[#F4F0E8] sm:text-4xl">
              观测口径与图源许可清册
            </h1>
            <p className="mt-1.5 max-w-[66ch] text-sm leading-relaxed text-[#A39E95]">
              《星轨手记 · OrbitManual》收录于空想阁 · 藏录。本页公开全站星历算法、轨道积分、链路损耗、三维资产与行星卫星影像来源，以及 18 幅航天器图版的核验许可记录。
            </p>
          </div>
          <div className="font-telemetry shrink-0 text-xs tracking-[0.06em] text-[#E6A85C]">
            {photoCount} 实拍 · {modelCount} 模型实拍 · {illusCount} 官方示意图
          </div>
        </div>

        {/* 3-Column Hairline Editorial Methodology */}
        <div className="mt-7 grid grid-cols-1 gap-6 border-b border-[#F4F0E8]/10 pb-8 md:grid-cols-3 md:gap-8">
          <div className="border-t border-[#E6A85C]/40 pt-3.5">
            <div className="font-telemetry text-[11px] text-[#E6A85C]">
              星历与轨道物理口径
            </div>
            <h2 className="font-display mt-1.5 text-lg font-medium text-[#F4F0E8]">
              <span className="font-telemetry">J2000</span> 开普勒星历与{" "}
              <span className="font-telemetry">RK4</span> 转移积分
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#A39E95]">
              行星位置采用 NASA JPL J2000 轨道根数牛顿迭代求解开普勒方程；光速通信按 SI 真空光速{" "}
              <span className="font-telemetry text-[#F4F0E8]">
                299,792.458&nbsp;km/s
              </span>{" "}
              与 X 波段（8.4 GHz）自由空间路径损耗实时演算；霍曼转移沙盘由 4 阶 Runge–Kutta 日心二体引力数值积分驱动。
            </p>
          </div>

          <div className="border-t border-[#E6A85C]/40 pt-3.5">
            <div className="font-telemetry text-[11px] text-[#E6A85C]">
              三维实物与行星卫星影像
            </div>
            <h2 className="font-display mt-1.5 text-lg font-medium text-[#F4F0E8]">
              NASA 公开三维模型与实拍地形
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#A39E95]">
              三维尺度室与俯拍探测车基于{" "}
              <span translate="no" className="text-[#F4F0E8]">
                NASA 3D Resources
              </span>{" "}
              公有领域工程模型与 Cycles 物理棚拍离线渲染；探测车延迟遥控底图取自 NASA MRO HiRISE 维多利亚陨石坑、LRO NAC 静海熔岩天坑与 USGS Landsat 巴林杰陨石坑真实卫星航拍；行星球体贴图基于 Solar System Scope（CC BY 4.0）重烘。
            </p>
          </div>

          <div className="border-t border-[#E6A85C]/40 pt-3.5">
            <div className="font-telemetry text-[11px] text-[#E6A85C]">
              零外链自托管与本地隐私
            </div>
            <h2 className="font-display mt-1.5 text-lg font-medium text-[#F4F0E8]">
              本地图版、子集字体与合成声景
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#A39E95]">
              全部图版、三维棚拍 WebP 与中英文字体均已本地压缩自托管，深空测控音效由浏览器原生 Web Audio API 纯代码实时合成，全程零第三方 CDN 外链。收藏与研读批注仅存在浏览器{" "}
              <code className="font-telemetry text-[#F4F0E8]">localStorage</code>
              ，不上传任何服务器。
            </p>
          </div>
        </div>

        {/* Full 18-Plate Provenance & Licensing Ledger */}
        <div className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
            <h2 className="font-display text-2xl font-medium text-[#F4F0E8]">
              全 <span className="font-telemetry">18</span> 幅航天器图版来源与许可清册
            </h2>
            <span className="font-telemetry text-xs text-[#8E8981]">
              公开来源与开源许可逐项核验
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="font-telemetry border-b border-[#F4F0E8]/14 text-[#8E8981]">
                  <th scope="col" className="py-2.5 pr-3 font-medium">
                    编号 / 机型
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    图版性质
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    画面主体说明
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    署名与许可协议
                  </th>
                  <th scope="col" className="py-2.5 pl-3 text-right font-medium">
                    核验
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F0E8]/8">
                {SPACECRAFT.map((craft) => (
                  <tr key={craft.id} className="align-top text-[#F4F0E8]">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="font-telemetry text-[11px] text-[#E6A85C]">
                        {craft.code} · {craft.agency}
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectCraft(craft)}
                        className="mt-0.5 text-left font-medium text-[#F4F0E8] hover:text-[#E6A85C] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                      >
                        {craft.name}
                      </button>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`font-telemetry inline-block text-[11px] ${
                          craft.imageKind === "photo"
                            ? "text-[#8E8981]"
                            : "text-[#E6A85C]"
                        }`}
                      >
                        {craft.imageKindLabel}
                      </span>
                    </td>
                    <td className="max-w-xs px-3 py-3 leading-relaxed text-[#A39E95]">
                      {craft.imageSubject}
                    </td>
                    <td className="font-telemetry px-3 py-3 leading-relaxed">
                      <div className="text-[#F4F0E8]">
                        {craft.imageAttribution}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#E6A85C]">
                        {craft.imageLicense}
                      </div>
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="flex flex-col items-end gap-1.5">
                        <a
                          href={craft.imageSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#E6A85C] hover:text-[#F4F0E8]"
                        >
                          <span>原始图源</span>
                          <ExternalLink className="size-3" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onInspectCraft(craft)}
                          className="inline-flex items-center gap-0.5 text-[#8E8981] hover:text-[#F4F0E8]"
                        >
                          <span>剖面</span>
                          <ArrowUpRight className="size-3" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom quick jumps */}
        <div className="mt-8 flex flex-wrap items-center gap-5 border-t border-[#F4F0E8]/9 pt-6 text-xs">
          <a
            href={buildPageHref("signal", {
              from: entrySource,
              target: "mars-avg",
            })}
            onClick={makeNavClick("signal", { target: "mars-avg" })}
            className="btn-tactile inline-flex min-h-10 items-center gap-1.5 bg-[#B8321A] px-5 py-2 font-medium text-[#FAF7F0] hover:bg-[#CC3A20]"
          >
            <span>前往光速通信与延迟遥控</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
          <a
            href={buildPageHref("atlas", { from: entrySource })}
            onClick={makeNavClick("atlas")}
            className="inline-flex items-center gap-1.5 text-[#E6A85C] hover:text-[#F4F0E8]"
          >
            <span>回到太阳系轨道演进沙盘</span>
          </a>
        </div>
      </div>
    </section>
  );
}
