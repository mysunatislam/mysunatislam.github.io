import type { Role } from './types'
export type Action = 'view_cases' | 'read_chart' | 'correct_label' | 'edit_letter' | 'approve_letter' | 'sign' | 'attest_urgent' | 'send' | 'build_appeal' | 'approve_appeal' | 'view_own_status' | 'approve_rule' | 'view_audit' | 'change_ai' | 'manage_users' | 'edit_memory'
export const ACTIONS: [Action, string][] = [['view_cases', "See the clinic's cases"], ['read_chart', 'Read a chart'], ['correct_label', 'Correct a label'], ['edit_letter', 'Create or edit a letter'], ['approve_letter', 'Approve a letter'], ['sign', 'Sign a request'], ['attest_urgent', 'Attest that a case is urgent'], ['send', 'Send a request'], ['build_appeal', 'Build an appeal draft'], ['approve_appeal', 'Approve an appeal'], ['view_own_status', 'See own status by code'], ['approve_rule', 'Approve or reject a rule'], ['view_audit', 'See the audit log'], ['change_ai', 'Change AI level and limits'], ['manage_users', 'Manage users'], ['edit_memory', 'Edit clinic memory']]
const M: Record<Role, Action[]> = {
  coordinator: ['view_cases', 'read_chart', 'correct_label', 'edit_letter', 'send', 'build_appeal', 'edit_memory'],
  doctor: ['view_cases', 'read_chart', 'correct_label', 'edit_letter', 'approve_letter', 'sign', 'attest_urgent', 'send', 'build_appeal', 'approve_appeal'],
  patient: ['view_own_status'],
  steward: ['approve_rule', 'view_audit', 'change_ai'],
  admin: ['view_audit', 'change_ai', 'manage_users'],
}
export const ROLES: Role[] = ['coordinator', 'doctor', 'patient', 'steward', 'admin']
export const ROLE_NAME: Record<Role, string> = { coordinator: 'Rosa, coordinator', doctor: 'Doctor', patient: 'Patient', steward: 'Rules Steward', admin: 'Admin' }
export const can = (role: Role, action: Action) => M[role].includes(action)
