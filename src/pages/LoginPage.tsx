import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Mail, Lock, GraduationCap, ShieldCheck } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { useAuthStore } from '@/store';
import { IS_MOCK_MODE, login, resetPassword } from '@/services/api';
import { ROUTES } from '@/lib/constants';
import { useToast } from '@/components/common/Toast';
import type { UserRole } from '@/types';
import { cn } from '@/lib/utils';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['student', 'admin']),
});

type FormData = z.infer<typeof schema>;

export function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { login: storeLogin } = useAuthStore();
  const { toast } = useToast();

  const initialRole: UserRole =
    searchParams.get('role') === 'admin' ? 'admin' : 'student';

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { role: initialRole },
  });

  useEffect(() => {
    const paramRole = searchParams.get('role');
    if (paramRole === 'admin' || paramRole === 'student') {
      setValue('role', paramRole);
    }
  }, [searchParams, setValue]);

  const selectedRole = watch('role');

  const onSubmit = async (data: FormData) => {
    try {
      const res = await login(data.email, data.password, data.role);
      storeLogin(res.user, res.token);
      toast('Welcome back!', 'success');
      const from = (location.state as { from?: { pathname: string } })?.from?.pathname;
      if (from && from !== ROUTES.LOGIN) {
        navigate(from, { replace: true });
      } else {
        navigate(data.role === 'admin' ? ROUTES.DOCUMENTS : ROUTES.CHAT, { replace: true });
      }
    } catch (err) {
      toast(
        err instanceof Error ? err.message : 'Invalid credentials. Please try again.',
        'error',
      );
    }
  };

  const fillDemo = (role: UserRole) => {
    setValue('role', role);
    setValue('email', role === 'admin' ? 'admin@acadiq.edu' : 'student@acadiq.edu');
    setValue('password', 'password123');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim() || resetNewPw.length < 6) {
      toast('Enter a valid email and password (6+ characters)', 'error');
      return;
    }
    setResetLoading(true);
    try {
      const res = await resetPassword(resetEmail.trim(), resetNewPw);
      toast(res.message, 'success');
      setForgotOpen(false);
      setResetEmail('');
      setResetNewPw('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to reset password', 'error');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-1">Welcome back</h1>
      <p className="text-sm text-[var(--text-secondary)] mb-8">
        Sign in to your account to continue
      </p>

      {/* Role picker */}
      <div className="mb-6">
        <label className="text-sm font-medium text-[var(--text-primary)] mb-2 block">Sign in as</label>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="User role">
          {([
            { value: 'student', label: 'Student', icon: GraduationCap, desc: 'Access chat & resources' },
            { value: 'admin', label: 'Admin', icon: ShieldCheck, desc: 'Manage documents & analytics' },
          ] as { value: UserRole; label: string; icon: typeof GraduationCap; desc: string }[]).map(
            ({ value, label, icon: Icon, desc }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selectedRole === value}
                onClick={() => setValue('role', value)}
                className={cn(
                  'flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all duration-150',
                  selectedRole === value
                    ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)] ring-1 ring-[var(--text-primary)] shadow-sm'
                    : 'border-[var(--border-color)] hover:border-neutral-400 dark:hover:border-neutral-600 hover:bg-[var(--bg-muted)] opacity-80 hover:opacity-100',
                )}
              >
                <Icon className={cn('h-5 w-5', selectedRole === value ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]')} />
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {label}
                </span>
                <span className="text-xs text-[var(--text-muted)]">{desc}</span>
              </button>
            ),
          )}
        </div>
        {errors.role && <p className="mt-1 text-xs text-red-500">{errors.role.message}</p>}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <Input
          id="login-email"
          type="email"
          label="Email address"
          placeholder="you@university.edu"
          autoComplete="email"
          leftIcon={<Mail className="h-4 w-4" />}
          error={errors.email?.message}
          {...register('email')}
        />

        <Input
          id="login-password"
          type={showPassword ? 'text' : 'password'}
          label="Password"
          placeholder="Enter your password"
          autoComplete="current-password"
          leftIcon={<Lock className="h-4 w-4" />}
          rightIcon={
            <button type="button" onClick={() => setShowPassword((p) => !p)} tabIndex={-1} aria-label="Toggle password visibility">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="flex items-center justify-between text-sm mt-1">
          <label className="flex items-center gap-2 cursor-pointer text-[var(--text-secondary)]">
            <input type="checkbox" className="rounded border-[var(--border-color)] accent-black dark:accent-white" />
            Remember me
          </label>
          <button
            type="button"
            onClick={() => setForgotOpen(true)}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium underline"
          >
            Forgot password?
          </button>
        </div>

        <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="mt-2 w-full">
          Sign In
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-[var(--text-secondary)]">
        Don't have an account?{' '}
        <Link to={ROUTES.SIGNUP} className="font-semibold text-[var(--text-primary)] underline hover:opacity-80">
          Sign up
        </Link>
      </p>

      {/* Demo credentials */}
      <div className="mt-6 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] p-3.5 space-y-2">
        {IS_MOCK_MODE ? (
          <p className="text-xs text-[var(--text-muted)] text-center">
            <span className="font-medium text-[var(--text-secondary)]">Mock Mode:</span> Any email + password (6+ chars) works.
          </p>
        ) : (
          <>
            <p className="text-xs text-[var(--text-muted)] text-center">
              <span className="font-medium text-[var(--text-secondary)]">Demo Accounts</span> (password:{' '}
              <code className="text-[var(--text-primary)]">password123</code>)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => fillDemo('student')}>
                Fill Student Demo
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => fillDemo('admin')}>
                Fill Admin Demo
              </Button>
            </div>
          </>
        )}
      </div>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent
          title="Reset Password"
          description="Enter your registered account email and a new password."
        >
          <form onSubmit={handleResetPassword} className="space-y-4 mt-2">
            <Input
              id="reset-email"
              type="email"
              label="Account Email"
              placeholder="student@acadiq.edu"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
            />
            <Input
              id="reset-new-password"
              type="password"
              label="New Password"
              placeholder="Minimum 6 characters"
              value={resetNewPw}
              onChange={(e) => setResetNewPw(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setForgotOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={resetLoading}>
                Update Password
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
