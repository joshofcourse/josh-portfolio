// Experiments shown on the spinning 3D ring (experiments.html). Edit freely:
//   thumb: { type: 'image' | 'video', src, w, h }, or omit it for a grey placeholder (ratio: w/h)
//   text:  paragraphs for the overlay
//   link:  live link for "Try it", or '' until it's hosted
window.EXPERIMENTS = [
  {
    slug: 'blender-scroll-model',
    title: 'Blender Scroll model',
    thumb: { type: 'video', src: 'assets/experiments/blender-scroll-model.mp4', w: 720, h: 788 }, // the live page scrolled down and back up
    text: [
      'A polished black hand and torch, modelled in Blender and brought into the browser with three.js. Scrolling spins it and pushes the camera in, and a shader pulls the colour channels apart as it moves.',
      'Description to come.',
    ],
    link: 'https://joshofcourse.github.io/blender-scroll-model/',
  },
  {
    slug: 'solved',
    title: 'Solved',
    thumb: { type: 'video', src: 'https://raredays-assets.s3.ca-central-1.amazonaws.com/Case+Studies/Mark+Manson/solved-tool.mp4', w: 1600, h: 980 },
    text: [
      'An interactive tool built for Mark Manson.',
      'Description to come.',
    ],
    link: '',
  },
  {
    slug: 'voice-chat',
    title: 'Rare Days voice chat',
    thumb: null, // placeholder: add an image of the voice chat page
    ratio: 16 / 10,
    text: [
      'A voice chat page for Rare Days.',
      'Description to come.',
    ],
    link: '',
  },
];
