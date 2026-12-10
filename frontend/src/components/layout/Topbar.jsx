
import {
  Search,
  Bell,
  ChevronDown,
  Menu,
} from 'lucide-react'

function Topbar({ onMenuClick }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 w-full min-w-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 shadow-sm sm:h-20 sm:px-6 lg:px-8">

      {/* Left Section */}
      <div className="flex min-w-0 items-center gap-3">

        <button
          onClick={onMenuClick}
          className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu size={22} />
        </button>

        <div className="min-w-0">
          <p className="hidden truncate text-xs text-slate-500 sm:block">
            Construction Monitoring Platform
          </p>

          <h2 className="truncate text-base font-bold text-[#17233c] sm:mt-1 sm:text-lg">
            Project Overview
          </h2>
        </div>

      </div>

      {/* Right Section */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-4">

        {/* Search */}
        <div className="hidden items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 md:flex">
          <Search size={17} className="shrink-0 text-slate-400" />

          <input
            type="text"
            placeholder="Search..."
            className="w-28 bg-transparent text-sm outline-none lg:w-36"
          />
        </div>

        {/* Notifications */}
        <button
          className="relative rounded-lg p-2 text-slate-500 transition hover:bg-slate-100"
          aria-label="Notifications"
        >
          <Bell size={20} />

          <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-orange-500" />
        </button>

        {/* Profile */}
        <button className="flex items-center gap-2 rounded-lg p-1.5 transition hover:bg-slate-100">

          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
            QA
          </div>

          <ChevronDown
            size={16}
            className="hidden text-slate-500 sm:block"
          />

        </button>

      </div>

    </header>
  )
}

export default Topbar
