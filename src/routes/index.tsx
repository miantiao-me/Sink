import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'

import { HomeCta } from '@/components/home/Cta'
import { HomeDownloads } from '@/components/home/Downloads'
import { HomeFeatures } from '@/components/home/Features'
import { HomeHero } from '@/components/home/Hero'
import { SiteDivider } from '@/components/home/SiteChrome'
import { HomeStats } from '@/components/home/Stats'
import { HomeTestimonials } from '@/components/home/Testimonials'
import { HomeLayout } from '@/components/HomeLayout'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'

export const Route = createFileRoute('/')({
  ssr: true,
  component: HomePage,
})

function HomePage() {
  const homeURL = useRuntimeConfigStore((state) => state.config.homeURL)

  // Client-side SPA navigation back to `/` bypasses the Worker redirect check;
  // honor SINK_HOME_URL / NUXT_PUBLIC_HOME_URL once runtime config is loaded.
  useEffect(() => {
    if (homeURL && typeof window !== 'undefined') window.location.assign(homeURL)
  }, [homeURL])

  return (
    <HomeLayout>
      <HomeHero />
      <SiteDivider />
      <HomeDownloads />
      <SiteDivider />
      <HomeStats />
      <SiteDivider />
      <HomeFeatures />
      <SiteDivider />
      <HomeTestimonials />
      <SiteDivider />
      <HomeCta />
    </HomeLayout>
  )
}
