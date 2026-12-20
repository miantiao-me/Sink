import { createFileRoute } from '@tanstack/react-router'

import { HomeLayout } from '@/components/HomeLayout'
import { LoginCard } from '@/components/login/LoginCard'

export const Route = createFileRoute('/dashboard/login')({
  ssr: false,
  component: LoginPage,
})

function LoginPage() {
  return (
    <HomeLayout>
      <div className="flex flex-1 items-center justify-center px-6 py-16">
        <LoginCard />
      </div>
    </HomeLayout>
  )
}
