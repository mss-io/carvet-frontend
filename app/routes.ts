import { type RouteConfig, index, route } from '@react-router/dev/routes'

export default [
  index('routes/home.tsx'),
  route('explore', 'routes/explore.tsx'),
  route('predict', 'routes/predict.tsx'),
  route('compare', 'routes/compare.tsx'),
  // Browsers reach this via the Worker's Accept: text/html branch; scripts still get JSON.
  route('api/health', 'routes/api-health.tsx'),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig
