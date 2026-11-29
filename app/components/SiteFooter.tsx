import { Link } from 'react-router'
import { version } from '../../package.json'

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="max-w-7xl mx-auto px-margin-mobile md:px-margin py-6 flex flex-col md:flex-row gap-3 md:items-center md:justify-between font-body-sm text-body-sm text-tertiary">
        <p>
          CarVet by Team Moneyball · Data: NRCan, OGL-Canada ·{' '}
          <Link to="/health" className="underline underline-offset-2 hover:text-primary">
            Status
          </Link>
          {' · '}
          <span className="font-code">v{version}</span>
        </p>
        <p>CarVet is a course mockup. Ratings come from official NRCan data; fuel costs and CO₂ bands are CarVet calculations.</p>
      </div>
    </footer>
  )
}
