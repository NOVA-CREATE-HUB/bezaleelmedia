import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { VideoPlayer } from "~/components/media/VideoPlayer";
import type { Block } from "~/lib/api/schemas";

/**
 * A CMS body: headings, text, images, galleries, videos, quotes and credits,
 * in the order the editor placed them, in a readable column. Images and
 * videos step out wider than the text. Unknown types were already dropped
 * by the schema.
 */
export function Blocks({ blocks }: { blocks: Block[] }) {
  if (!blocks.length) return null;
  return (
    <div className="blocks">
      {blocks.map((block) => {
        switch (block.type) {
          case "heading": {
            const Tag = (`h${block.value.level}` as "h2" | "h3" | "h4");
            return (
              <Tag key={block.id} className={block.value.level === 2 ? "h3" : "text-xl font-medium tracking-tight"}>
                {block.value.text}
              </Tag>
            );
          }
          case "rich_text":
            // Sanitised on the backend (nh3) before it is stored.
            return <div key={block.id} className="prose-b" dangerouslySetInnerHTML={{ __html: block.value }} />;
          case "image":
            return (
              <figure key={block.id} className="blocks-wide">
                <ResponsiveImage image={block.value.image} sizes="(min-width: 1100px) 1000px, 92vw" className="w-full rounded-(--radius-card)" />
                {block.value.caption ? <figcaption className="eb mt-3">{block.value.caption}</figcaption> : null}
              </figure>
            );
          case "gallery":
            return (
              <div key={block.id} className="blocks-wide grid grid-cols-2 gap-3 md:grid-cols-3">
                {block.value.images.map((image) => (
                  <ResponsiveImage key={image.id} image={image} sizes="(min-width: 768px) 33vw, 50vw" className="aspect-[4/5] w-full rounded-2xl object-cover" />
                ))}
              </div>
            );
          case "video":
            return (
              <div key={block.id} className="blocks-wide">
                <VideoPlayer video={block.value} sizes="(min-width: 1100px) 1000px, 92vw" />
              </div>
            );
          case "quote":
            return (
              <blockquote key={block.id} className="grid gap-4 border-l-2 border-lime pl-6">
                <p className="sub">{block.value.text}</p>
                {block.value.attribution ? <footer className="eb">{block.value.attribution}</footer> : null}
              </blockquote>
            );
          case "credits":
            return (
              <dl key={block.id} className="ticks">
                {block.value.map((c, i) => (
                  <div key={i} className="flex justify-between gap-6">
                    <dt className="text-fg-2">{c.role}</dt>
                    <dd className="text-right">{c.name}</dd>
                  </div>
                ))}
              </dl>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
