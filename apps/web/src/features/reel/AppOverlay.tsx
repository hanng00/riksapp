/**
 * What the apps lay on top of a reel, to see what they hide. Only in the
 * preview: it is ordinary page on top of the canvas, so no saved video can
 * hold it. Drawn after the apps as they look at the end of 2026; they move
 * things around, and give no exact measures for ordinary posts.
 */
import type { ComponentType, CSSProperties, ReactNode } from "react"
import {
  BookmarkIcon,
  CameraIcon,
  EllipsisIcon,
  EllipsisVerticalIcon,
  ForwardIcon,
  HeartIcon,
  MessageCircleIcon,
  MessageSquareTextIcon,
  Music2Icon,
  PlusIcon,
  Repeat2Icon,
  SearchIcon,
  SendIcon,
  Shuffle,
} from "lucide-react"

import { W } from "./dots"

export type App = "tiktok" | "reels" | "shorts"
export const APPS: { id: App; name: string }[] = [
  { id: "tiktok", name: "TikTok" },
  { id: "reels", name: "Reels" },
  { id: "shorts", name: "Shorts" },
]

/** Reel pixels, whatever size the phone is drawn at. */
const px = (n: number) => `${(n / W) * 100}cqw`

const At = (p: {
  x?: number
  right?: number
  y: number
  size?: number
  width?: number
  style?: CSSProperties
  children: ReactNode
}) => (
  <div
    className="absolute flex items-center whitespace-nowrap"
    style={{
      left: p.x === undefined ? undefined : px(p.x),
      right: p.right === undefined ? undefined : px(p.right),
      top: px(p.y),
      width: p.width && px(p.width),
      fontSize: px(p.size ?? 40),
      gap: px(22),
      ...p.style,
    }}
  >
    {p.children}
  </div>
)
type Icon = ComponentType<{
  style?: CSSProperties
  strokeWidth?: number
  fill?: string
}>
/** The column of buttons, each centred on the same line. */
const Rail = (p: {
  x: number
  size: number
  solid?: boolean
  items: [Icon, number][]
}) =>
  p.items.map(([Icon, y]) => (
    <div
      key={y}
      className="absolute -translate-1/2"
      style={{ left: px(p.x), top: px(y) }}
    >
      <Icon
        strokeWidth={p.solid ? 1.5 : 2}
        fill={p.solid ? "currentColor" : "none"}
        style={{ width: px(p.size), height: px(p.size) }}
      />
    </div>
  ))
/** An account without a face or a name it doesn't have. */
const Face = ({ size, square }: { size: number; square?: boolean }) => (
  <span
    className="block shrink-0 border border-white bg-[#8d8593]"
    style={{
      width: px(size),
      height: px(size),
      borderRadius: square ? px(14) : "50%",
    }}
  />
)
const Text = (p: { children: ReactNode; lines?: number }) => (
  <span
    className="whitespace-normal"
    style={{
      display: "-webkit-box",
      WebkitBoxOrient: "vertical",
      WebkitLineClamp: p.lines ?? 1,
      overflow: "hidden",
      lineHeight: 1.3,
    }}
  >
    {p.children}
  </span>
)

export function AppOverlay({
  app,
  account,
  text,
}: {
  app: App
  account: string
  /** The post's own text, which the apps cut short. */
  text: string
}) {
  const name = account.trim() || "Din redaktion"
  return (
    <div
      aria-hidden
      data-app={app}
      className="pointer-events-none absolute inset-0 overflow-hidden font-sans text-white [filter:drop-shadow(0_0_2px_rgb(0_0_0/0.45))]"
      style={{ containerType: "inline-size" }}
    >
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-black/45 to-transparent" />
      {app === "tiktok" && (
        <>
          <At
            x={0}
            width={W}
            y={84}
            size={44}
            style={{ justifyContent: "center", gap: px(44) }}
          >
            <span className="font-semibold opacity-70">Följer</span>
            <span className="border-b-2 border-white font-bold">För dig</span>
          </At>
          <Rail x={1000} size={60} items={[[SearchIcon, 114]]} />
          <At x={926} y={838}>
            <Face size={116} />
          </At>
          <div
            className="absolute grid -translate-x-1/2 place-items-center rounded-full bg-[#ff2c55]"
            style={{
              left: px(984),
              top: px(930),
              width: px(48),
              height: px(48),
            }}
          >
            <PlusIcon
              strokeWidth={3}
              style={{ width: px(34), height: px(34) }}
            />
          </div>
          <Rail
            x={984}
            size={88}
            solid
            items={[
              [HeartIcon, 1070],
              [MessageCircleIcon, 1222],
              [BookmarkIcon, 1374],
              [ForwardIcon, 1526],
            ]}
          />
          <At x={934} y={1650}>
            <Face size={100} />
          </At>
          <At x={36} y={1540} size={44} width={820}>
            <span className="truncate font-bold">{name}</span>
          </At>
          <At x={36} y={1606} width={820}>
            <Text lines={2}>{text}</Text>
          </At>
          <At x={36} y={1730} size={38}>
            <Music2Icon style={{ width: px(38), height: px(38) }} />{" "}
            originalljud
          </At>
        </>
      )}
      {app === "reels" && (
        <>
          <At x={44} y={80} size={60}>
            <span className="font-bold">Reels</span>
          </At>
          <Rail x={1000} size={70} items={[[CameraIcon, 118]]} />
          <Rail
            x={988}
            size={78}
            items={[
              [HeartIcon, 1080],
              [MessageCircleIcon, 1230],
              [Repeat2Icon, 1380],
              [SendIcon, 1530],
              [EllipsisIcon, 1660],
            ]}
          />
          <At x={948} y={1740}>
            <Face size={80} square />
          </At>
          <At x={40} y={1630} width={840}>
            <Face size={92} />
            <span className="truncate font-bold">{name}</span>
            <span
              className="rounded-[0.4em] border border-white font-semibold"
              style={{ padding: `${px(8)} ${px(24)}` }}
            >
              Följ
            </span>
          </At>
          <At x={40} y={1752} width={840}>
            <Text>{text}</Text>
          </At>
        </>
      )}
      {app === "shorts" && (
        <>
          <Rail x={880} size={66} items={[[SearchIcon, 114]]} />
          <Rail x={1000} size={66} items={[[EllipsisVerticalIcon, 114]]} />
          <Rail
            x={984}
            size={80}
            items={[
              [HeartIcon, 1070],
              [MessageSquareTextIcon, 1230],
              [ForwardIcon, 1390],
              [Shuffle, 1550],
            ]}
          />
          <At x={934} y={1660}>
            <Face size={100} square />
          </At>
          <At x={40} y={1600} width={840}>
            <Face size={92} />
            <span className="truncate font-semibold">{name}</span>
            <span
              className="rounded-full bg-white font-semibold text-black"
              style={{ padding: `${px(12)} ${px(30)}` }}
            >
              Prenumerera
            </span>
          </At>
          <At x={40} y={1722} size={42} width={840}>
            <Text>{text}</Text>
          </At>
        </>
      )}
    </div>
  )
}
