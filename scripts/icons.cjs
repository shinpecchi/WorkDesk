/**
 * assets/icon の絵（SVG）から、Windows用の .ico を作る。絵を直したときだけ動かす。
 * 使い方：npm run icons
 */
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const dir = join(__dirname, '../assets/icon')
/** 24以下は、線を太くした小さい表示用の絵を使う */
const sizes = [16, 20, 24, 32, 40, 48, 64, 256]

/** 絵を、決まった大きさの点の集まり（RGBA）とPNGにする。画面の中で動く */
const draw = async (svg, size) => {
  const image = new Image()
  image.src = `data:image/svg+xml;base64,${svg}`
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const pen = canvas.getContext('2d')
  pen.drawImage(image, 0, 0, size, size)
  return { pixels: Array.from(pen.getImageData(0, 0, size, size).data), png: canvas.toDataURL('image/png').split(',')[1] }
}

/** 小さいものは、古い読み方しかできない場所でも出るよう、圧縮しない形（BMP）にする */
function bitmap(size, pixels) {
  const maskRow = Math.ceil(size / 32) * 4
  const data = Buffer.alloc(40 + size * size * 4 + maskRow * size)
  data.writeUInt32LE(40, 0)
  data.writeInt32LE(size, 4)
  data.writeInt32LE(size * 2, 8)
  data.writeUInt16LE(1, 12)
  data.writeUInt16LE(32, 14)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4
      const to = 40 + ((size - 1 - y) * size + x) * 4
      data.set([pixels[from + 2], pixels[from + 1], pixels[from], pixels[from + 3]], to)
      if (pixels[from + 3] === 0) data[40 + size * size * 4 + (size - 1 - y) * maskRow + (x >> 3)] |= 0x80 >> (x & 7)
    }
  }
  return data
}

function ico(images) {
  const head = Buffer.alloc(6 + images.length * 16)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(images.length, 4)
  let offset = head.length
  images.forEach(({ size, data }, index) => {
    const at = 6 + index * 16
    head[at] = head[at + 1] = size % 256
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(data.length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += data.length
  })
  return Buffer.concat([head, ...images.map(({ data }) => data)])
}

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false })
  await window.loadURL('about:blank')
  for (const name of ['light', 'dark']) {
    const images = []
    for (const size of sizes) {
      const svg = readFileSync(join(dir, `${name}${size <= 24 ? '-small' : ''}.svg`)).toString('base64')
      const { pixels, png } = await window.webContents.executeJavaScript(`(${draw})('${svg}', ${size})`)
      images.push({ size, data: size === 256 ? Buffer.from(png, 'base64') : bitmap(size, pixels) })
    }
    writeFileSync(join(dir, `${name}.ico`), ico(images))
  }
  app.exit(0)
})
