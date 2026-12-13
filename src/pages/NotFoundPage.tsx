import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <div className="mb-8">
        <BrandMark size="lg" />
      </div>
      <div className="max-w-md w-full text-center space-y-4">
        <p className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
          404
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
          Page not found
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          The route you requested does not exist or has been moved. Return to your messaging workspace to continue.
        </p>
        <div className="pt-2">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go to workspace</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
