export interface ModuleSummary { name: string, icon: string, description: string }

// Shortened from each module's own description in the application.
export const modules: ModuleSummary[] = [
  { name: 'Box office', icon: 'i-lucide-ticket', description: 'What is on sale and for how much, seats, reservations paid for at the desk, orders and tickets.' },
  { name: 'Public site', icon: 'i-lucide-globe', description: 'What\'s on, a page for each production, the archive of past shows and a calendar feed.' },
  { name: 'Payments', icon: 'i-lucide-credit-card', description: 'Payment providers and card readers, one payment for several things, till sessions and refunds.' },
  { name: 'Bar', icon: 'i-lucide-wine', description: 'Products, sizes, price lists, stock, allergens and age checks, on the same till as tickets.' },
  { name: 'Front of house', icon: 'i-lucide-users', description: 'Duties, the rota, sign-up, the authority a shift gives and the record of each night.' },
  { name: 'Membership', icon: 'i-lucide-id-card', description: 'Schemes, who holds them and until when, the members\' area and the lists a scheme checks.' },
  { name: 'Membership fees', icon: 'i-lucide-hand-coins', description: 'Prices for each scheme and taking the fee online, or leave it off if members pay elsewhere.' },
  { name: 'Finance', icon: 'i-lucide-book-open-check', description: 'A balanced, sealed ledger of every sale, refund, fee and payout, with periods a treasurer closes.' },
  { name: 'Reports', icon: 'i-lucide-chart-column', description: 'Tickets, takings and attendance by performance, production or season, read live.' },
  { name: 'Promotions', icon: 'i-lucide-tag', description: 'Promo codes, amounts and percentages off, set prices, multi-buys and basket offers.' },
  { name: 'Forms', icon: 'i-lucide-clipboard-list', description: 'Your own forms, with logic, versions and, where a form wants one, review and a decision.' },
  { name: 'Training', icon: 'i-lucide-graduation-cap', description: 'Courses, sign-offs, records that lapse, and the competencies a duty can require.' },
  { name: 'Availability', icon: 'i-lucide-calendar-check', description: 'Members say when they are free, with a weekly pattern and dated exceptions.' },
  { name: 'Room bookings', icon: 'i-lucide-door-open', description: 'Members ask for a room or a van; rules confirm, refer or refuse, and nothing double-books.' },
  { name: 'Inventory', icon: 'i-lucide-package', description: 'Props, costume, set and kit: where each thing is, who has borrowed it and whether it is safe.' },
  { name: 'Programme planning', icon: 'i-lucide-kanban', description: 'Work out a season on a board before it is scheduled, and see what would stop it publishing.' },
  { name: 'Companies', icon: 'i-lucide-building', description: 'Visiting companies and hirers, from enquiry to settling up, with agreements and guest places.' },
  { name: 'Budgets', icon: 'i-lucide-wallet', description: 'What each production and department may spend, approved by someone else, against the ledger.' },
  { name: 'Fundraising', icon: 'i-lucide-heart-handshake', description: 'Take gifts online into funds you set up, and keep the record of every gift.' },
  { name: 'Awards', icon: 'i-lucide-award', description: 'Fellowships and commendations, who holds them, and the ticket price an award may carry.' },
  { name: 'Invoices and exports', icon: 'i-lucide-file-spreadsheet', description: 'Export the ledger in the layout another set of books takes, with each account under its code.' },
]
