import news0 from './assets/news/0.jpg'
import news1 from './assets/news/1.jpg'
import news2 from './assets/news/2.jpg'
import news3 from './assets/news/3.jpg'
import news4 from './assets/news/4.jpg'
import news5 from './assets/news/5.jpg'
import news6 from './assets/news/6.jpg'
import news7 from './assets/news/7.jpg'
import news8 from './assets/news/8.jpg'
import news9 from './assets/news/9.jpg'
import news10 from './assets/news/10.jpg'
import news11 from './assets/news/11.jpg'
const newsPhotos = [
  news0,
  news1,
  news2,
  news3,
  news4,
  news5,
  news6,
  news7,
  news8,
  news9,
  news10,
  news11,
].map(assetUrl)
import products0 from './assets/products/0.jpg'
import products1 from './assets/products/1.jpg'
import products2 from './assets/products/2.jpg'
import products3 from './assets/products/3.jpg'
import products4 from './assets/products/4.jpg'
import products5 from './assets/products/5.jpg'
import products6 from './assets/products/6.jpg'
import products7 from './assets/products/7.jpg'
import products8 from './assets/products/8.jpg'
import products9 from './assets/products/9.jpg'
import products10 from './assets/products/10.jpg'
import products11 from './assets/products/11.jpg'
import products12 from './assets/products/12.jpg'
import products13 from './assets/products/13.jpg'
import products14 from './assets/products/14.jpg'
import products15 from './assets/products/15.jpg'
const productsPhotos = [
  products0,
  products1,
  products2,
  products3,
  products4,
  products5,
  products6,
  products7,
  products8,
  products9,
  products10,
  products11,
  products12,
  products13,
  products14,
  products15,
].map(assetUrl)
function assetUrl(image: string | { src: string }) {
  return typeof image === 'string' ? image : image.src
}
export const newsPhoto = (id: number) => newsPhotos[id]
export const productPhoto = (id: number) => productsPhotos[id]
export const avatar = newsPhoto(11)
export const time = (at: number) => new Date(at).toLocaleTimeString('zh-CN', { hour12: false })
export const dateTime = (at: number) => new Date(at).toLocaleString('zh-CN', { hour12: false })
export function relative(at: number, now: number) {
  const n = Math.floor((now - at) / 60000)
  return n < 1
    ? '刚刚'
    : n < 60
      ? n + ' 分钟前'
      : n < 1440
        ? Math.floor(n / 60) + ' 小时前'
        : Math.floor(n / 1440) + ' 天前'
}
