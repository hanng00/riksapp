import { createCn } from "cn/config"

/**
 * clsx + tailwind-merge, told about our own type ramp: without it,
 * `text-footnote text-muted-foreground` would read as two colours and keep
 * only one of them.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "large",
            "title1",
            "title2",
            "title3",
            "headline",
            "body",
            "reading",
            "callout",
            "subhead",
            "footnote",
            "caption",
            "caption2",
          ],
        },
      ],
      shadow: [{ shadow: ["card", "raised"] }],
    },
  },
})
