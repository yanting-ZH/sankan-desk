'use client'
import dynamic from 'next/dynamic'
const Dashboard = dynamic(() => import('../main'), { ssr: false })
export default function Page() {
  return <Dashboard connected />
}
