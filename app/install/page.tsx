// /install: the same install steps the app shows in a browser tab; a direct link to send workers.
import type { Metadata } from 'next'
import { InstallGuide } from '@/components/install-guide'

export const metadata: Metadata = {
  title: 'Install Gilead',
  description: 'Add the Gilead shifts app to your phone’s home screen.',
}

export default function InstallPage() {
  return <InstallGuide />
}
