// Experiments shown on the spinning 3D ring (experiments.html). Edit freely:
//   thumb: { type: 'image' | 'video', src, w, h }, or omit it for a grey placeholder (ratio: w/h)
//   text:  paragraphs shown beside the thumbnail when it's opened
//   link:  live link for "Try it live", or '' until it's hosted
//   gallery: more images / videos after the text in the opened row, each { type, src, w, h }
//            (w/h sets its shape; every item in the row is the same height)
window.EXPERIMENTS = [
  {
    slug: 'blender-scroll-model',
    title: 'Blender Scroll model',
    // The live page scrolled down and back up. The video is 720 × 788; w/h is the Figma slot's
    // landscape shape (593 × 518), and the video fills it, cropped a little top and bottom.
    thumb: { type: 'video', src: 'assets/experiments/blender-scroll-model.mp4', w: 593, h: 518 },
    text: [
      'A recent Godly branding project between our designer, Em, and I, led me to explore Blender MCP and the possibilities of 3D opportunities based on conceptual imagery.',
    ],
    link: 'https://joshofcourse.github.io/blender-scroll-model/',
    gallery: [
      { type: 'image', src: 'assets/experiments/blender-chrome.jpg', w: 402, h: 518 },
      { type: 'image', src: 'assets/experiments/blender-viewport.jpg', w: 599, h: 517 },
    ],
  },
  {
    slug: 'solved',
    title: 'Solved',
    thumb: { type: 'video', src: 'https://raredays-assets.s3.ca-central-1.amazonaws.com/Case+Studies/Mark+Manson/solved-tool.mp4', w: 1600, h: 980 },
    text: [
      'An interactive tool built for Mark Manson.',
      'Description to come.',
    ],
    link: 'https://joshofcourse.github.io/solved-generator/',
  },
  {
    slug: 'voice-chat',
    title: 'Rare Days voice chat',
    thumb: { type: 'image', src: 'assets/experiments/voice-chat-ray.jpg', w: 1600, h: 989 },
    text: [
      'A voice chat page for Rare Days.',
      'Description to come.',
    ],
    link: 'https://joshofcourse.github.io/rare-days-site-guide/',
    gallery: [
      { type: 'image', src: 'assets/experiments/voice-chat-explore.jpg', w: 1600, h: 1002 },
      { type: 'video', src: 'assets/experiments/voice-chat.mp4', w: 1280, h: 1347 },
    ],
  },
];
