import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogEntryDetailSheet } from '@/components/logs/log-entry-detail-sheet';
import { LogEntryRow } from '@/components/logs/log-entry-row';
import { AddMedicationSheet } from '@/components/shift/add-medication-sheet';
import { EditMedicationSheet } from '@/components/shift/edit-medication-sheet';
import { CollapsibleContactRow } from '@/components/patient/collapsible-contact-row';
import { DeletePatientDialog } from '@/components/patient/delete-patient-dialog';
import { FlagPresetSheet } from '@/components/patient/flag-preset-sheet';
import { EditPatientSheet } from '@/components/patient/edit-patient-sheet';
import { InviteSheet } from '@/components/patient/invite-sheet';
import { TransferPrimarySheet } from '@/components/patient/transfer-primary-sheet';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Toast } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { useActivityLog, type ActivityLogEntry } from '@/hooks/use-activity-log';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useCareTeam, type CareTeamMember, type MembershipRole } from '@/hooks/use-care-team';
import { useFlagPresets, type FlagPreset } from '@/hooks/use-flag-presets';
import { useInvites, type PendingInvite } from '@/hooks/use-invites';
import { useMedications, type Medication } from '@/hooks/use-medications';
import { useMyCapabilities } from '@/hooks/use-my-capabilities';
import { useMyRole } from '@/hooks/use-my-role';
import { usePatientDocuments, type PatientDocument } from '@/hooks/use-patient-documents';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { parseConditions } from '@/lib/conditions';
import { formatFileSize, MAX_DOCUMENT_LABEL } from '@/lib/documents';
import { openDocumentUrl, PREFERS_DOWNLOAD_URL } from '@/lib/open-document';
import { useResponsiveLayout } from '@/lib/responsive';
import { computeAge, formatDateStamp, formatDob } from '@/lib/format-time';
import { usePatientContext } from '@/lib/patient-context';
import { assignableRoles, canRemoveMember, ROLE_LABEL } from '@/lib/roles';
import { getSeverityColor, SEVERITY_LABEL } from '@/lib/severity';

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function formatAgeSex(dob: string | null, sex: string | null): string | null {
  const parts: string[] = [];
  if (dob) parts.push(String(computeAge(dob)));
  if (sex) parts.push(sex[0].toUpperCase());
  return parts.length > 0 ? parts.join(', ') : null;
}

const LOG_PAGE_SIZE = 15;

function SectionCard({
  title,
  headerRight,
  children,
}: {
  title: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: muted }]}>{title}</Text>
        {headerRight}
      </View>
      <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
        {children}
      </View>
    </View>
  );
}

export function PatientProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { contentWidthStyle } = useResponsiveLayout();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const danger = useThemeColor({}, 'danger');

  const { user, patient, updatePatient, deletePatient, refetchPatients } = usePatientContext();
  const {
    medications,
    loading: medsLoading,
    refetch: refetchMedications,
    addMedication,
    updateMedication,
    deleteMedication,
  } = useMedications(patient.id);
  const {
    members,
    loading: teamLoading,
    refetch: refetchTeam,
    leaveCareTeam,
    transferPrimaryCaretaker,
    removeMember,
  } = useCareTeam(patient.id);
  const { role: myRole, loading: myRoleLoading, refetch: refetchMyRole } = useMyRole(patient.id);
  const { capabilities, refetch: refetchCapabilities } = useMyCapabilities(patient.id);
  const canInvite = myRole === 'primary_caretaker' || myRole === 'family_admin';
  const isPrimary = myRole === 'primary_caretaker';
  const {
    presets: flagPresets,
    loading: presetsLoading,
    refetch: refetchFlagPresets,
    addPreset,
    updatePreset,
    deletePreset,
  } = useFlagPresets(patient.id);
  const {
    invites,
    refetch: refetchInvites,
    sendInvite,
    cancelInvite,
  } = useInvites(patient.id, canInvite ? user.id : null);
  const {
    documents,
    loading: documentsLoading,
    uploading: documentUploading,
    refetch: refetchDocuments,
    uploadDocument,
    deleteDocument,
    getDocumentUrl,
  } = usePatientDocuments(patient.id, user.id);
  // Mirrors patient_document_insert_caretakers/patient_document_select_members
  // in 20260813000000_patient_role_settings.sql (which superseded the old
  // hardcoded "caretaker + primary" rule from 20260811030000, now the
  // *default* rather than a fixed law): a primary_caretaker can open either
  // up per-role, per-patient. RLS is what enforces both; this is only what
  // decides which controls are worth rendering.
  const canUploadDocuments = capabilities.canUploadDocuments;
  const canViewDocuments = capabilities.canViewDocuments;
  const {
    entries: logEntries,
    loading: logsLoading,
    error: logsError,
    refetch: refetchLogs,
    deleteEntry,
    updateEntry,
  } = useActivityLog(patient.id);

  // Tabs stay mounted when inactive, so without this anything logged from
  // the Shift tab (intake, medications, check-ins, flags) would never show
  // up here until a full reload. Care Team is included so a newly-accepted
  // invite shows up as soon as this tab regains focus.
  useFocusEffect(
    useCallback(() => {
      refetchLogs();
      refetchTeam();
      refetchDocuments();
      // A primary_caretaker can change what my role is allowed to do from
      // the Permissions screen while I'm elsewhere in the app — refetching
      // on focus is what makes a capability revoked mid-session actually
      // take effect here rather than waiting for a reload.
      refetchCapabilities();
    }, [refetchLogs, refetchTeam, refetchDocuments, refetchCapabilities])
  );

  // Explicit pull-to-refresh, covering everything on the screen rather than
  // just the on-focus subset above — the shortest path to a forced reload
  // without leaving and returning to this tab.
  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      refetchLogs(),
      refetchTeam(),
      refetchDocuments(),
      refetchMedications(),
      refetchMyRole(),
      refetchFlagPresets(),
      refetchInvites(),
      refetchCapabilities(),
    ]);
    setRefreshing(false);
  }, [
    refetchLogs,
    refetchTeam,
    refetchDocuments,
    refetchMedications,
    refetchMyRole,
    refetchFlagPresets,
    refetchInvites,
    refetchCapabilities,
  ]);
  const { message, action, showToast } = useToast();
  const [addVisible, setAddVisible] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [editingMedication, setEditingMedication] = useState<Medication | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<ActivityLogEntry | null>(null);
  const [cancelingInvite, setCancelingInvite] = useState<PendingInvite | null>(null);
  const [logsExpanded, setLogsExpanded] = useState(false);
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [leavingTeam, setLeavingTeam] = useState(false);
  const [transferVisible, setTransferVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [removingMember, setRemovingMember] = useState<CareTeamMember | null>(null);
  const [presetSheetVisible, setPresetSheetVisible] = useState(false);
  const [deletingDocument, setDeletingDocument] = useState<PatientDocument | null>(null);
  // Which row is waiting on a signed URL. Per-row rather than a screen-wide
  // flag so the spinner appears on the document that was actually tapped.
  const [openingDocumentId, setOpeningDocumentId] = useState<string | null>(null);
  // Non-null when the preset sheet was opened by tapping an existing preset
  // (edit) rather than "+ Add" (create).
  const [editingPreset, setEditingPreset] = useState<FlagPreset | null>(null);
  const ageSex = formatAgeSex(patient.dob, patient.sex);
  const conditions = parseConditions(patient.primary_conditions);
  const hasEmergencyContact = !!(patient.emergency_contact_name || patient.emergency_contact_phone);
  const hasPrimaryDoctor = !!(patient.primary_doctor_name || patient.primary_doctor_phone);

  const handleDelete = (entry: ActivityLogEntry) => {
    const { undo } = deleteEntry(entry);
    showToast(`Deleted "${entry.title}"`, { action: { label: 'Undo', onPress: undo }, durationMs: 5000 });
  };

  const handleLeavePress = () => setLeaveConfirmVisible(true);

  const handleUploadDocument = async () => {
    const result = await uploadDocument();
    // Backing out of the system file picker isn't an outcome worth a toast.
    if (result.canceled) return;
    showToast(result.error ?? `${result.name} uploaded`);
  };

  const handleOpenDocument = async (doc: PatientDocument) => {
    setOpeningDocumentId(doc.id);
    const { url, error } = await getDocumentUrl(doc, { download: PREFERS_DOWNLOAD_URL });
    setOpeningDocumentId(null);
    if (error || !url) {
      showToast(error ?? 'That document couldn’t be opened.');
      return;
    }
    await openDocumentUrl(url, doc.name);
  };

  const handleDeleteDocumentConfirm = async () => {
    if (!deletingDocument) return;
    const doc = deletingDocument;
    setDeletingDocument(null);
    const { error } = await deleteDocument(doc);
    showToast(error ?? `${doc.name} deleted`);
  };

  const handleDeleteConfirm = async () => {
    const result = await deletePatient();
    if (!result.error) {
      setDeleteVisible(false);
      await refetchPatients();
    }
    return result;
  };

  const handleLeaveConfirm = async () => {
    if (leavingTeam) return;
    setLeavingTeam(true);
    const result = await leaveCareTeam(patient.id);
    setLeavingTeam(false);
    setLeaveConfirmVisible(false);
    if (result.error) {
      showToast(result.error);
      return;
    }
    await refetchPatients();
  };

  const transferCandidates = members.filter((m) => m.userId !== user.id);

  const handleTransferConfirm = async (membershipId: string, outgoingRole: MembershipRole) => {
    const result = await transferPrimaryCaretaker(patient.id, membershipId, outgoingRole);
    if (!result.error) {
      await Promise.all([refetchTeam(), refetchMyRole()]);
      // Names the caller's new role back to them: the screen they're looking
      // at is about to lose controls, and this is the sentence that explains
      // why.
      showToast(`Primary caretaker transferred — you're now ${ROLE_LABEL[outgoingRole]}`);
    }
    return result;
  };

  const handleRemoveConfirm = async () => {
    if (!removingMember) return;
    const member = removingMember;
    setRemovingMember(null);
    const result = await removeMember(member.id);
    if (result.error) {
      showToast(result.error);
      return;
    }
    await refetchTeam();
    showToast(`${member.name} removed from the care team`);
  };

  // A patient whose only member is its creator. That's every patient the
  // moment it's created (create_patient() always makes the caller primary —
  // 20260811000000_create_patient_always_primary.sql), and it's the state
  // where "hand this team to someone else" is a two-step job: there's nobody
  // to transfer to yet. The Transfer link below only appears once there is,
  // so without this the intent has nowhere to land.
  const soloPrimary = isPrimary && !teamLoading && transferCandidates.length === 0;

  // Deep link from the post-creation handoff prompt ("Invite Someone" in
  // PatientCreatedBody): the tab tree remounts on creation, so the intent
  // travels as a route param rather than as state. Guarded by a ref because
  // this tab stays mounted — reopening it after closing the invite sheet
  // must not reopen the sheet.
  const { invite: inviteParam } = useLocalSearchParams<{ invite?: string }>();
  const inviteParamHandled = useRef(false);
  // Waits for the role to resolve: canInvite is false for a frame while
  // my_role() is in flight, and consuming the param then would swallow it.
  useEffect(() => {
    if (inviteParam !== '1' || inviteParamHandled.current || myRoleLoading) return;
    inviteParamHandled.current = true;
    if (canInvite) setInviteVisible(true);
  }, [inviteParam, canInvite, myRoleLoading]);

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, contentWidthStyle, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={accent} />
        }>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerIdentity}>
              <Text style={[styles.name, { color: text }]}>{patient.name}</Text>
              {ageSex && <Text style={[styles.ageSex, { color: muted }]}>{ageSex}</Text>}
            </View>
            <Pressable onPress={() => setEditVisible(true)} hitSlop={8}>
              <Text style={[styles.addLink, { color: accent }]}>Edit</Text>
            </Pressable>
          </View>
          {patient.dob && (
            <Text style={[styles.dob, { color: muted }]}>Born {formatDob(patient.dob)}</Text>
          )}
        </View>

        {conditions.length > 0 && (
          <SectionCard title="Primary Conditions">
            <View style={styles.conditionsRow}>
              {conditions.map((condition, i) => (
                <View key={`${condition}-${i}`} style={[styles.conditionTag, { backgroundColor: border }]}>
                  <Text style={[styles.conditionTagText, { color: text }]}>{condition}</Text>
                </View>
              ))}
            </View>
          </SectionCard>
        )}

        {(hasEmergencyContact || hasPrimaryDoctor) && (
          <SectionCard title="Emergency Contact">
            {hasEmergencyContact && (
              <CollapsibleContactRow
                name={patient.emergency_contact_name}
                phone={patient.emergency_contact_phone}
                fallbackLabel="Emergency contact"
              />
            )}
            {hasPrimaryDoctor && (
              <CollapsibleContactRow
                name={patient.primary_doctor_name}
                phone={patient.primary_doctor_phone}
                fallbackLabel="Primary doctor"
                bordered={hasEmergencyContact}
              />
            )}
          </SectionCard>
        )}

        <SectionCard
          title="Medications"
          headerRight={
            <Pressable onPress={() => setAddVisible(true)} hitSlop={8}>
              <Text style={[styles.addLink, { color: accent }]}>+ Add</Text>
            </Pressable>
          }>
          {medsLoading ? (
            <ActivityIndicator />
          ) : medications.length === 0 ? (
            <Text style={[styles.bodyText, { color: muted }]}>No medications yet.</Text>
          ) : (
            medications.map((med, i) => (
              <Pressable
                key={med.id}
                onPress={() => setEditingMedication(med)}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                  pressed && styles.rowPressed,
                ]}>
                <View style={styles.rowLeft}>
                  <Text style={[styles.rowTitle, { color: text }]}>{med.name}</Text>
                  {med.dosage && <Text style={[styles.rowMeta, { color: muted }]}>{med.dosage}</Text>}
                </View>
                <IconSymbol name="pencil" size={16} color={muted} />
              </Pressable>
            ))
          )}
        </SectionCard>

        {/* The paperwork that arrives with a patient — discharge summaries,
            med lists, hospital printouts. Storage and retrieval only: nothing
            is read out of the file, so a scan is worth exactly as much here
            as a native PDF. canViewDocuments/canUploadDocuments default to
            "everyone active" / "primary + caretaker" but are now per-patient
            configurable — see role-permissions-screen.tsx; isPrimary for who
            can remove stays fixed. */}
        {canViewDocuments && (
          <SectionCard
            title="Documents"
            headerRight={
              canUploadDocuments ? (
                <Pressable onPress={handleUploadDocument} disabled={documentUploading} hitSlop={8}>
                  <Text
                    style={[
                      styles.addLink,
                      { color: accent },
                      documentUploading && styles.rowPressed,
                    ]}>
                    {documentUploading ? 'Uploading…' : '+ Upload'}
                  </Text>
                </Pressable>
              ) : undefined
            }>
            {documentsLoading ? (
              <ActivityIndicator />
            ) : documents.length === 0 ? (
              <Text style={[styles.bodyText, { color: muted }]}>
                {canUploadDocuments
                  ? `No documents yet. Attach a discharge summary, med list or hospital printout — PDF or image, up to ${MAX_DOCUMENT_LABEL}.`
                  : 'No documents yet.'}
              </Text>
            ) : (
              documents.map((doc, i) => {
                const size = formatFileSize(doc.sizeBytes);
                return (
                  <Pressable
                    key={doc.id}
                    onPress={() => handleOpenDocument(doc)}
                    accessibilityLabel={`Open ${doc.name}`}
                    style={({ pressed }) => [
                      styles.row,
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                      pressed && styles.rowPressed,
                    ]}>
                    <View style={styles.documentIdentity}>
                      <IconSymbol
                        name={doc.mimeType?.startsWith('image/') ? 'photo.fill' : 'doc.fill'}
                        size={20}
                        color={muted}
                      />
                      <View style={styles.rowLeft}>
                        <Text style={[styles.rowTitle, { color: text }]} numberOfLines={1}>
                          {doc.name}
                        </Text>
                        <Text style={[styles.rowMeta, { color: muted }]} numberOfLines={1}>
                          {formatDateStamp(doc.uploadedAt)} · {doc.uploadedByName}
                          {size ? ` · ${size}` : ''}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.rowActions}>
                      {openingDocumentId === doc.id ? (
                        <ActivityIndicator size="small" />
                      ) : (
                        <IconSymbol name="arrow.down.circle" size={18} color={muted} />
                      )}
                      {isPrimary && (
                        <Pressable
                          onPress={() => setDeletingDocument(doc)}
                          hitSlop={8}
                          accessibilityLabel={`Delete ${doc.name}`}>
                          <IconSymbol name="xmark" size={16} color={muted} />
                        </Pressable>
                      )}
                    </View>
                  </Pressable>
                );
              })
            )}
          </SectionCard>
        )}

        {/* Flag presets are patient config, managed here by the
            primary_caretaker and whichever roles they've opted in via
            role-permissions-screen.tsx (writes require can_manage_flag_presets
            in RLS — see 20260813000000_patient_role_settings.sql). They
            surface as quick-tap prefills in the Check In flow (Part B #6). */}
        {capabilities.canManageFlagPresets && (
          <SectionCard
            title="Flag Presets"
            headerRight={
              <Pressable
                onPress={() => {
                  setEditingPreset(null);
                  setPresetSheetVisible(true);
                }}
                hitSlop={8}>
                <Text style={[styles.addLink, { color: accent }]}>+ Add</Text>
              </Pressable>
            }>
            {presetsLoading ? (
              <ActivityIndicator />
            ) : flagPresets.length === 0 ? (
              <Text style={[styles.bodyText, { color: muted }]}>
                No presets yet. Add quick flags like “Fall risk” for faster check-ins.
              </Text>
            ) : (
              // Tapping the row edits the preset in place (same sheet as
              // "+ Add", prefilled) — matching how a medication row opens its
              // editor. Delete stays as its own hit target on the right, so
              // the two actions can't be confused for each other.
              flagPresets.map((preset, i) => (
                <Pressable
                  key={preset.id}
                  onPress={() => {
                    setEditingPreset(preset);
                    setPresetSheetVisible(true);
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                    pressed && styles.rowPressed,
                  ]}>
                  <View style={styles.rowLeft}>
                    {/* Severity dot + label mirror how the flag will actually
                        render in FlagsList, so the preset's configured
                        severity is legible without opening the editor. */}
                    <View style={styles.presetTitleRow}>
                      <View
                        style={[
                          styles.severityDot,
                          { backgroundColor: getSeverityColor(colors, preset.severity) },
                        ]}
                      />
                      <Text style={[styles.rowTitle, { color: text }]}>{preset.label}</Text>
                    </View>
                    <Text style={[styles.rowMeta, { color: muted }]} numberOfLines={1}>
                      {SEVERITY_LABEL[preset.severity]}
                      {preset.description !== preset.label ? ` · ${preset.description}` : ''}
                    </Text>
                  </View>
                  <View style={styles.rowActions}>
                    <IconSymbol name="pencil" size={16} color={muted} />
                    <Pressable
                      onPress={async () => {
                        const result = await deletePreset(preset.id);
                        if (!result.error) showToast(`Removed “${preset.label}”`);
                        else showToast(result.error);
                      }}
                      hitSlop={8}>
                      <IconSymbol name="xmark" size={16} color={muted} />
                    </Pressable>
                  </View>
                </Pressable>
              ))
            )}
          </SectionCard>
        )}

        <SectionCard
          title="Care Team"
          headerRight={
            canInvite || isPrimary ? (
              <View style={styles.teamHeaderLinks}>
                {/* Only the primary_caretaker configures what other roles
                    can do — see role-permissions-screen.tsx and the RLS this
                    is backed by in 20260813000000_patient_role_settings.sql. */}
                {isPrimary && (
                  <Pressable onPress={() => router.push('/patient-permissions')} hitSlop={8}>
                    <Text style={[styles.addLink, { color: accent }]}>Permissions</Text>
                  </Pressable>
                )}
                {canInvite && (
                  <Pressable onPress={() => setInviteVisible(true)} hitSlop={8}>
                    <Text style={[styles.addLink, { color: accent }]}>+ Invite</Text>
                  </Pressable>
                )}
              </View>
            ) : undefined
          }>
          {teamLoading ? (
            <ActivityIndicator />
          ) : members.length === 0 ? (
            <Text style={[styles.bodyText, { color: muted }]}>No care team members yet.</Text>
          ) : (
            members.map((member, i) => (
              <View
                key={member.id}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
                <View style={styles.memberIdentity}>
                  <View style={[styles.memberAvatar, { backgroundColor: accentSoft }]}>
                    <Text style={[styles.memberAvatarText, { color: accent }]}>{initials(member.name)}</Text>
                  </View>
                  <Text style={[styles.rowTitle, { color: text }]}>{member.name}</Text>
                </View>
                <View style={styles.memberTrailing}>
                  <Text style={[styles.rowMeta, { color: muted }]}>{ROLE_LABEL[member.role]}</Text>
                  {/* Emergency removal. Shown to the primary_caretaker on
                      anyone, and — new in
                      20260811010000_family_admin_remove_member.sql — to a
                      family_admin on anyone but the primary_caretaker, so a
                      dismissed caretaker's access can be cut without waiting
                      for the primary caretaker to be reachable. */}
                  {canRemoveMember(myRole, member, user.id) && (
                    <Pressable
                      onPress={() => setRemovingMember(member)}
                      hitSlop={8}
                      accessibilityLabel={`Remove ${member.name} from the care team`}>
                      <IconSymbol name="xmark" size={16} color={muted} />
                    </Pressable>
                  )}
                </View>
              </View>
            ))
          )}
        </SectionCard>

        {myRole && (
          <View style={styles.teamLinks}>
            {myRole === 'primary_caretaker' && transferCandidates.length > 0 && (
              <Pressable onPress={() => setTransferVisible(true)} hitSlop={8}>
                <Text style={[styles.teamLinkText, { color: accent }]}>Transfer Primary Caretaker</Text>
              </Pressable>
            )}
            {soloPrimary && (
              <Text style={[styles.teamHint, { color: muted }]}>
                You&apos;re the only person on this care team. If someone else should run it, invite
                them above — Transfer Primary Caretaker appears here once there&apos;s someone to
                hand it to.
              </Text>
            )}
            {myRole === 'primary_caretaker' ? (
              // A primary_caretaker can never leave (that would orphan the
              // patient — see 20260721000000_leave_care_team.sql), so the
              // equivalent "get this patient off my list" action here is
              // archiving the patient (see DeletePatientDialog) instead of a
              // Leave link that would just fail.
              <Pressable onPress={() => setDeleteVisible(true)} hitSlop={8}>
                <Text style={[styles.teamLinkText, { color: danger }]}>Delete Patient</Text>
              </Pressable>
            ) : (
              <Pressable onPress={handleLeavePress} hitSlop={8}>
                <Text style={[styles.teamLinkText, { color: danger }]}>Leave Care Team</Text>
              </Pressable>
            )}
          </View>
        )}

        {canInvite && invites.length > 0 && (
          <SectionCard title="Pending Invites">
            {invites.map((invite, i) => (
              <View
                key={invite.id}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
                <View style={styles.rowLeft}>
                  <Text style={[styles.rowTitle, { color: text }]}>{invite.email}</Text>
                  <Text style={[styles.rowMeta, { color: muted }]}>{ROLE_LABEL[invite.role]}</Text>
                </View>
                <Pressable onPress={() => setCancelingInvite(invite)} hitSlop={8}>
                  <IconSymbol name="xmark" size={16} color={muted} />
                </Pressable>
              </View>
            ))}
          </SectionCard>
        )}

        {/* Three independently-configurable things share this one section:
            the log itself (can_view_activity_log), the report export
            (can_export_reports) and the edit-history link (can_view_audit_trail)
            — see 20260813000000_patient_role_settings.sql. Only the latter is
            RLS-enforced (record_edit's own select policy); the log and
            export links are UI-only, since both just read tables that stay
            readable by every active member for other screens — hiding them
            here is a convenience, not a boundary. The section itself
            disappears only if all three are off. */}
        {(capabilities.canViewActivityLog || capabilities.canExportReports || capabilities.canViewAuditTrail) && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: muted }]}>Activity Log</Text>
              <View style={styles.logLinks}>
                {capabilities.canExportReports && (
                  <Pressable onPress={() => router.push('/reports')} hitSlop={8}>
                    <Text style={[styles.addLink, { color: accent }]}>Export</Text>
                  </Pressable>
                )}
                {capabilities.canViewAuditTrail && (
                  <Pressable onPress={() => router.push('/audit')} hitSlop={8}>
                    <Text style={[styles.addLink, { color: accent }]}>Edit history</Text>
                  </Pressable>
                )}
              </View>
            </View>
            {!capabilities.canViewActivityLog ? (
              <Text style={[styles.bodyText, { color: muted }]}>
                You don&apos;t have access to the activity log.
              </Text>
            ) : logsLoading ? (
              <ActivityIndicator />
            ) : logsError ? (
              <Text style={[styles.bodyText, { color: danger }]}>{logsError}</Text>
            ) : logEntries.length === 0 ? (
              <Text style={[styles.bodyText, { color: muted }]}>Nothing logged for {patient.name} yet.</Text>
            ) : (
              <View style={styles.logList}>
                {(logsExpanded ? logEntries : logEntries.slice(0, LOG_PAGE_SIZE)).map((entry) => (
                  <LogEntryRow key={entry.id} entry={entry} onPress={() => setSelectedEntry(entry)} />
                ))}
                {!logsExpanded && logEntries.length > LOG_PAGE_SIZE && (
                  <Pressable onPress={() => setLogsExpanded(true)} hitSlop={8} style={styles.seeFullHistory}>
                    <Text style={[styles.addLink, { color: accent }]}>
                      See full history ({logEntries.length - LOG_PAGE_SIZE} more)
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <AddMedicationSheet
        visible={addVisible}
        onClose={() => setAddVisible(false)}
        onAdd={async (fields) => {
          const result = await addMedication(fields);
          if (!result.error) showToast(`${fields.name} added`);
          return result;
        }}
      />
      <EditMedicationSheet
        visible={!!editingMedication}
        medication={editingMedication}
        canDelete={myRole === 'primary_caretaker'}
        onClose={() => setEditingMedication(null)}
        onSave={async (id, fields) => {
          const result = await updateMedication(id, fields);
          if (!result.error) showToast(`${fields.name} updated`);
          return result;
        }}
        onDelete={async (id) => {
          const med = medications.find((m) => m.id === id);
          const result = await deleteMedication(id);
          if (!result.error) showToast(med ? `${med.name} deleted` : 'Medication deleted');
          return result;
        }}
      />
      <FlagPresetSheet
        visible={presetSheetVisible}
        preset={editingPreset}
        onClose={() => setPresetSheetVisible(false)}
        onSave={async (label, description, severity) => {
          if (editingPreset) {
            const result = await updatePreset(editingPreset.id, label, description, severity);
            if (!result.error) showToast(`Updated “${label}”`);
            return result;
          }
          const result = await addPreset(label, description, severity);
          if (!result.error) showToast(`Added “${label}”`);
          return result;
        }}
      />
      <EditPatientSheet
        visible={editVisible}
        patient={patient}
        onClose={() => setEditVisible(false)}
        onSave={async (fields) => {
          const result = await updatePatient(fields);
          if (!result.error) showToast('Patient updated');
          return result;
        }}
      />
      <InviteSheet
        visible={inviteVisible}
        allowedRoles={assignableRoles(myRole)}
        onClose={() => setInviteVisible(false)}
        onInvite={async (email, role) => {
          const result = await sendInvite(email, role);
          if (!result.error && !result.needsSignup) showToast(`Invited ${email}`);
          return result;
        }}
      />
      <ConfirmDialog
        visible={!!cancelingInvite}
        title="Cancel this invite?"
        message={cancelingInvite ? `${cancelingInvite.email} won't be able to accept it anymore.` : ''}
        confirmLabel="Cancel Invite"
        destructive
        onCancel={() => setCancelingInvite(null)}
        onConfirm={async () => {
          if (!cancelingInvite) return;
          const invite = cancelingInvite;
          setCancelingInvite(null);
          const result = await cancelInvite(invite.id);
          if (!result.error) showToast(`Invite to ${invite.email} canceled`);
        }}
      />
      <ConfirmDialog
        visible={leaveConfirmVisible}
        title="Leave this care team?"
        message={`You'll lose access to ${patient.name}'s information. You can be re-invited later.`}
        confirmLabel="Leave"
        destructive
        onCancel={() => setLeaveConfirmVisible(false)}
        onConfirm={handleLeaveConfirm}
      />
      <ConfirmDialog
        visible={!!removingMember}
        title={removingMember ? `Remove ${removingMember.name}?` : ''}
        message={
          removingMember
            ? `${removingMember.name} loses access to ${patient.name}'s information immediately. Anything they already logged stays on the record. They can be invited back later by the primary caretaker.`
            : ''
        }
        confirmLabel="Remove"
        destructive
        onCancel={() => setRemovingMember(null)}
        onConfirm={handleRemoveConfirm}
      />
      <ConfirmDialog
        visible={!!deletingDocument}
        title={deletingDocument ? `Delete ${deletingDocument.name}?` : ''}
        message="The file is removed for the whole care team and can't be recovered."
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeletingDocument(null)}
        onConfirm={handleDeleteDocumentConfirm}
      />
      <TransferPrimarySheet
        visible={transferVisible}
        candidates={transferCandidates}
        onClose={() => setTransferVisible(false)}
        onTransfer={handleTransferConfirm}
      />
      <DeletePatientDialog
        visible={deleteVisible}
        patientName={patient.name}
        onCancel={() => setDeleteVisible(false)}
        onConfirm={handleDeleteConfirm}
      />
      <LogEntryDetailSheet
        visible={!!selectedEntry}
        entry={selectedEntry}
        entries={logEntries}
        onClose={() => setSelectedEntry(null)}
        onSave={async (entry, changes) => {
          const result = await updateEntry(entry, changes);
          if (!result.error) showToast('Entry updated');
          return result;
        }}
        onDelete={handleDelete}
      />
      <Toast message={message} action={action} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 24,
  },
  header: {
    gap: 2,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerIdentity: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    flexShrink: 1,
  },
  name: {
    fontSize: 24,
    fontWeight: '700',
  },
  ageSex: {
    fontSize: 16,
    fontWeight: '600',
  },
  dob: {
    fontSize: 14,
  },
  section: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  addLink: {
    fontSize: 14,
    fontWeight: '600',
  },
  teamHeaderLinks: {
    flexDirection: 'row',
    gap: 16,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 4,
  },
  bodyText: {
    fontSize: 15,
    lineHeight: 21,
    padding: 12,
  },
  conditionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
  },
  conditionTag: {
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  conditionTagText: {
    fontSize: 14,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  rowPressed: {
    opacity: 0.6,
  },
  rowLeft: {
    flexShrink: 1,
    gap: 1,
  },
  presetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  severityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  // Edit affordance + delete, spaced far enough apart to be distinct taps.
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 13,
  },
  memberIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  documentIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  memberAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: {
    fontSize: 13,
    fontWeight: '700',
  },
  logList: {
    gap: 8,
  },
  logLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  seeFullHistory: {
    alignSelf: 'center',
    paddingVertical: 10,
  },
  teamLinks: {
    alignItems: 'center',
    gap: 8,
    marginTop: -12,
  },
  teamLinkText: {
    fontSize: 14,
    fontWeight: '600',
  },
  teamHint: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  memberTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
