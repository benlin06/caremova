import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { DateField } from '@/components/ui/date-field';
import { PillSelect } from '@/components/ui/pill-select';
import type { Patient, PatientEditableFields } from '@/hooks/use-patient';
import { useThemeColor } from '@/hooks/use-theme-color';
import { parseConditions, serializeConditions } from '@/lib/conditions';

type EditPatientSheetProps = {
  visible: boolean;
  patient: Patient;
  onClose: () => void;
  onSave: (fields: PatientEditableFields) => Promise<{ error: string | null }>;
};

const SEX_OPTIONS: { value: string; label: string }[] = [
  { value: 'Male', label: 'Male' },
  { value: 'Female', label: 'Female' },
  { value: 'Other', label: 'Other' },
];

export function EditPatientSheet({ visible, patient, onClose, onSave }: EditPatientSheetProps) {
  const [name, setName] = useState(patient.name);
  const [dob, setDob] = useState<string | null>(patient.dob);
  const [sex, setSex] = useState<string | null>(patient.sex);
  const [conditions, setConditions] = useState<string[]>(() => parseConditions(patient.primary_conditions));
  const [newCondition, setNewCondition] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState(patient.emergency_contact_name ?? '');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(patient.emergency_contact_phone ?? '');
  const [primaryDoctorName, setPrimaryDoctorName] = useState(patient.primary_doctor_name ?? '');
  const [primaryDoctorPhone, setPrimaryDoctorPhone] = useState(patient.primary_doctor_phone ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setName(patient.name);
      setDob(patient.dob);
      setSex(patient.sex);
      setConditions(parseConditions(patient.primary_conditions));
      setNewCondition('');
      setEmergencyContactName(patient.emergency_contact_name ?? '');
      setEmergencyContactPhone(patient.emergency_contact_phone ?? '');
      setPrimaryDoctorName(patient.primary_doctor_name ?? '');
      setPrimaryDoctorPhone(patient.primary_doctor_phone ?? '');
      setErrorMessage(null);
    }
  }, [visible, patient]);

  const addCondition = () => {
    const trimmed = newCondition.trim();
    if (!trimmed) return;
    setConditions((prev) => [...prev, trimmed]);
    setNewCondition('');
  };

  const removeCondition = (index: number) => {
    setConditions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('Name is required.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onSave({
      name: trimmedName,
      dob,
      sex,
      primary_conditions: serializeConditions(conditions),
      emergency_contact_name: emergencyContactName.trim() || null,
      emergency_contact_phone: emergencyContactPhone.trim() || null,
      primary_doctor_name: primaryDoctorName.trim() || null,
      primary_doctor_phone: primaryDoctorPhone.trim() || null,
    });
    setSubmitting(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Edit Patient</Text>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Name</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            value={name}
            onChangeText={setName}
            editable={!submitting}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Date of Birth</Text>
          <DateField value={dob} onChange={setDob} disabled={submitting} />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Sex</Text>
          <PillSelect options={SEX_OPTIONS} value={sex} onChange={setSex} disabled={submitting} allowDeselect />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Primary Conditions</Text>
          {conditions.length > 0 && (
            <View style={styles.tagRow}>
              {conditions.map((condition, index) => (
                <View key={`${condition}-${index}`} style={[styles.tag, { backgroundColor: surface, borderColor: border }]}>
                  <Text style={[styles.tagText, { color: text }]}>{condition}</Text>
                  <Pressable
                    onPress={() => removeCondition(index)}
                    disabled={submitting}
                    hitSlop={8}
                    style={({ pressed }) => pressed && styles.dim}>
                    <Text style={[styles.tagRemove, { color: muted }]}>×</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
          <View style={styles.addRow}>
            <TextInput
              style={[styles.input, styles.addInput, { color: text, borderColor: border, backgroundColor: surface }]}
              placeholder="Add a condition"
              placeholderTextColor={muted}
              value={newCondition}
              onChangeText={setNewCondition}
              onSubmitEditing={addCondition}
              returnKeyType="done"
              editable={!submitting}
            />
            <Pressable
              onPress={addCondition}
              disabled={submitting || !newCondition.trim()}
              style={({ pressed }) => [
                styles.addButton,
                { backgroundColor: accent },
                (pressed || submitting || !newCondition.trim()) && styles.dim,
              ]}>
              <Text style={styles.addButtonText}>+</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Emergency Contact</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            placeholder="Name"
            placeholderTextColor={muted}
            value={emergencyContactName}
            onChangeText={setEmergencyContactName}
            editable={!submitting}
          />
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            placeholder="Phone"
            placeholderTextColor={muted}
            keyboardType="phone-pad"
            value={emergencyContactPhone}
            onChangeText={setEmergencyContactPhone}
            editable={!submitting}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Primary Doctor</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            placeholder="Name"
            placeholderTextColor={muted}
            value={primaryDoctorName}
            onChangeText={setPrimaryDoctorName}
            editable={!submitting}
          />
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            placeholder="Phone"
            placeholderTextColor={muted}
            keyboardType="phone-pad"
            value={primaryDoctorPhone}
            onChangeText={setPrimaryDoctorPhone}
            editable={!submitting}
          />
        </View>

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleSave}
          disabled={submitting}
          style={({ pressed }) => [
            styles.saveButton,
            { backgroundColor: accent },
            (pressed || submitting) && styles.dim,
          ]}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save</Text>}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  tagText: {
    fontSize: 14,
    fontWeight: '600',
  },
  tagRemove: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 16,
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
  },
  addInput: {
    flex: 1,
  },
  addButton: {
    width: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  error: {
    fontSize: 14,
  },
  saveButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
