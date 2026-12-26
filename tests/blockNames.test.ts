import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DashboardView } from '../src/components/DashboardView';
import { ProfileSetupView } from '../src/components/ProfileSetupView';
import { StudentPortalView } from '../src/components/StudentPortalView';
import { validateBlockName } from '../src/services/blockNames';
import type { StudentUser, WardenUser } from '../src/types';

vi.mock('../src/firebase', () => ({ auth: { currentUser: null }, db: {} }));

const chief: WardenUser = {
  id: 'chief', name: 'Warden', role: 'warden', level: 'chief', blockId: 'BLOCK-A',
  hostelCode: 'SAME-CODE', hostelName: 'East & West', block: 'Old Name',
};

describe('Block names', () => {
  it('allows custom names, trims outer spaces and rejects blank, multiline and oversized names', () => {
    for (const name of ['  East & West  ', 'छात्रावास १', 'A'.repeat(128)]) {
      expect(validateBlockName(name)).toBeNull();
    }
    for (const name of ['  ', '', 'A\nB', 'A\u0000B', 'A'.repeat(129)]) {
      expect(validateBlockName(name)).toBeTruthy();
    }
  });

  it('shows one consistent name and offers Rename only to chiefs on both screens', () => {
    for (const level of ['staff', 'chief'] as const) {
      const currentUser = { ...chief, level };
      const onRenameBlock = vi.fn();
      const dashboard = React.createElement(DashboardView, {
        currentUser, onRenameBlock, complaints: [], isChief: level === 'chief',
        isWarden: true, onSelectComplaint: vi.fn(), onGoToRegister: vi.fn(),
      });
      const settings = React.createElement(ProfileSetupView, {
        currentUser, onRenameBlock, onProfileComplete: vi.fn(), isEditingExisting: true,
      });
      for (const screen of [dashboard, settings]) {
        const html = renderToStaticMarkup(screen);
        expect(html).toContain('East &amp; West');
        expect(html).toContain('SAME-CODE');
        expect(html).not.toContain('Old Name');
        expect(html).not.toContain('Block A (Boys Hostel)');
        expect(html.includes('aria-label="Rename block"')).toBe(level === 'chief');
      }
    }
  });

  it('shows the shared label on the student dashboard and locked profile without an editor', () => {
    const currentUser: StudentUser = {
      id: 'resident', name: 'Student', role: 'student', room: '101', approvalStatus: 'approved',
      block: 'Old Name', hostelName: 'East & West', hostelCode: 'OLD-CODE', blockId: 'BLOCK-A',
    };
    for (const screen of [
      React.createElement(StudentPortalView, {
        currentUser, complaints: [], onSelectComplaint: vi.fn(), onGoToSubmit: vi.fn(),
      }),
      React.createElement(ProfileSetupView, { currentUser, onProfileComplete: vi.fn() }),
    ]) {
      const html = renderToStaticMarkup(screen);
      expect(html).toContain('East &amp; West');
      expect(html).not.toContain('Old Name');
      expect(html).not.toContain('Rename block');
    }
  });
});
