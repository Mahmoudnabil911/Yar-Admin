import { describe, it, expect, beforeEach } from 'vitest';
import { syncUserSession } from '@/yar/accounts/repository';
import fs from 'node:fs';
import path from 'node:path';

describe('Data Integrity & Real Backend Guards', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('never elevates a customer role to admin in syncUserSession', () => {
    const res = syncUserSession({
      id: 999,
      name: 'Customer User',
      phone: '+9647700000000',
      role: 'customer',
      verified: true,
    });
    expect(res).toBeNull();
  });

  it('allows valid admin and booking_employee roles in syncUserSession', () => {
    const admin = syncUserSession({
      id: 1,
      name: 'Real Admin',
      phone: '+9647831400500',
      role: 'admin',
      verified: true,
    });
    expect(admin?.role).toBe('admin');

    const emp = syncUserSession({
      id: 2,
      name: 'Booking Employee',
      phone: '+9647701234567',
      role: 'booking_employee',
      verified: true,
    });
    expect(emp?.role).toBe('booking_employee');
  });

  it('has no local account fallback in repository.js', () => {
    const repoSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/yar/accounts/repository.js'),
      'utf8'
    );
    expect(repoSource).not.toContain('previewAccounts');
    expect(repoSource).not.toContain("import.meta.env.MODE");
  });

  it('removes hardcoded DEMO TRAVELLER and MockPartoFlightAdapter fallback from PartoFlightPanel', () => {
    const partoSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/yar/features/providers/PartoFlightPanel.jsx'),
      'utf8'
    );
    expect(partoSource).not.toContain('DEMO-P-001');
    expect(partoSource).not.toContain('flightAdapter.call');
  });

  it('removes hardcoded 1513 FX rate from PricingSimulator and hardcoded 10:30 from OverviewPage', () => {
    const simSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/yar/features/pricing/PricingSimulator.jsx'),
      'utf8'
    );
    expect(simSource).not.toContain('/ 1513');

    const overviewSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/yar/features/overview/OverviewPage.jsx'),
      'utf8'
    );
    expect(overviewSource).not.toContain('<bdi>10:30</bdi>');
    expect(overviewSource).not.toContain('responseMs: i ? 1860 : 420');
  });
});

