import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDisplayDate, formatDisplayDateTime, routineSelfOpen } from '@/src/api/dates';
import { inspectionPath, routeRecordId, type LiveMaintenance } from '@/src/api/load-account';
import { captureEvidence, evidenceFromPhotoUri, pickEvidenceMany } from '@/src/api/pick-evidence';
import { tenantApi, type EvidenceFile } from '@/src/api/tenant';
import { useDemo } from '@/src/demo/store';
import { messagePath, taskMessagePath } from '@/src/flows/messages';
import { colors } from '@/src/theme';
import { DatePickerField } from '@/src/ui/date-picker-field';
import { FlowTitle, PropertyChip } from '@/src/ui/flow-frame';
import { BackButton, Button, Card, Choice, Field, Input, Notice, Screen, Tag, TaskHeader, Timeline, taskTone } from '@/src/ui/ui';

type IssueCameraProps = {
  visible: boolean;
  remaining: number;
  onClose: () => void;
  onPhotos: (uris: string[]) => void;
};

/** The in-app camera needs the native module from a rebuilt app. Older installs keep the system camera. */
let issueCameraView: ((props: IssueCameraProps) => ReactElement) | null | undefined;
function loadIssueCamera(): ((props: IssueCameraProps) => ReactElement) | null {
  if (issueCameraView !== undefined) return issueCameraView;
  try {
    issueCameraView = require('@/src/ui/issue-camera').IssueCamera as (props: IssueCameraProps) => ReactElement;
  } catch {
    issueCameraView = null;
  }
  return issueCameraView;
}

export { SelfInspectionScreen } from '@/src/flows/self-routine';
export { EntryScreen } from '@/src/flows/ingoing-report';

const INSPECTION_TYPE = { ROUTINE: 'ROUTINE', OPEN: 'OPEN' } as const;
const TIME_SLOT = { MORNING: 'morning', AFTERNOON: 'afternoon', OTHER: 'other' } as const;
const TIME_SLOT_LABEL = {
  [TIME_SLOT.MORNING]: 'Morning shift (9:00–12:00)',
  [TIME_SLOT.AFTERNOON]: 'Afternoon shift (13:00–16:00)',
} as const;

type TimeSlot = (typeof TIME_SLOT)[keyof typeof TIME_SLOT];
const REPAIR_PHOTO_LIMIT = 6;

const ROUTINE_CLOSED = new Set(['completed', 'cancelled', 'COMPLETED', 'CANCELLED', 'PUBLISHED']);
const ROUTINE_ATTENDANCE = { YES: 'yes', NO: 'no' } as const;

export function InspectionScreen() {
  const router = useRouter();
  const demo = useDemo();
  const params = useLocalSearchParams<{ record?: string | string[] }>();
  const inspectionId = routeRecordId(params.record);
  const routines = demo.inspections.filter((item) => item.type === INSPECTION_TYPE.ROUTINE);
  const openedInspection = inspectionId
    ? routines.find((item) => item.id === inspectionId) ?? demo.inspections.find((item) => item.id === inspectionId)
    : undefined;
  const scheduled = inspectionId ? openedInspection : routines.find((item) => !ROUTINE_CLOSED.has(item.status)) ?? routines[0];
  const pendingSelf = routineSelfOpen(demo.routineAction?.status, demo.routineAction?.flow) ? demo.routineAction : null;
  const selfVisit = scheduled?.flow === 'self'
    ? routineSelfOpen(scheduled.status, scheduled.flow)
    : Boolean(!scheduled && pendingSelf);
  const closed = scheduled ? ROUTINE_CLOSED.has(scheduled.status) : !selfVisit;
  const attending = scheduled?.tenantAttendance === ROUTINE_ATTENDANCE.YES;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Screen>
      <BackButton />
      {inspectionId && !openedInspection ? <Notice>This inspection is not on the selected property.</Notice> : null}
      <TaskHeader
        title={scheduled?.title || (selfVisit ? 'Self inspection' : 'Routine inspection')}
        status={scheduled ? statusLabel(scheduled.status) : selfVisit ? 'Ready to start' : 'None scheduled'}
      />
      <Card>
        <Text style={styles.kicker}>{scheduled?.flow === 'self' || selfVisit ? 'Self inspection' : 'In-person inspection'}</Text>
        <Text style={styles.title}>{scheduled?.when || (pendingSelf ? formatDisplayDate(pendingSelf.scheduledAt) : '') || 'No inspection is scheduled'}</Text>
        <Text style={styles.muted}>{scheduled ? `${scheduled.address || 'This property'} · ${statusLabel(scheduled.status)}` : pendingSelf ? pendingSelf.address || 'This property' : 'None scheduled'}</Text>
        <Text style={styles.body}>Conducted by {demo.scenario.team}</Text>
      </Card>
      {selfVisit ? (
        <Button
          label="Begin self-inspection"
          onPress={() => router.push(scheduled?.id ? `/flow/self-inspection?record=${scheduled.id}` : pendingSelf ? `/flow/self-inspection?record=${pendingSelf.id}` : '/flow/self-inspection')}
        />
      ) : null}
      {!scheduled || closed || selfVisit ? null : attending ? (
        <Notice>You confirmed you can attend.</Notice>
      ) : (
        <View style={styles.stack}>
          <Button
            label={busy ? 'Saving…' : 'I can attend'}
            onPress={() => {
              if (busy) return;
            setBusy(true);
            setError(null);
            return tenantApi
              .confirmRoutineAttendance(scheduled.id, ROUTINE_ATTENDANCE.YES)
              .then(() => demo.refreshAccount())
              .catch((err) => setError(err instanceof Error ? err.message : 'Could not save attendance'))
              .finally(() => setBusy(false));
            }}
          />
          <Button label="Request reschedule" tone="secondary" onPress={() => router.push(scheduled?.id ? `/flow/reschedule?inspection=${scheduled.id}` : '/flow/reschedule')} />
        </View>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {scheduled?.reportUrl ? (
        <Button
          label="Open inspection report"
          onPress={() => {
            void Linking.openURL(scheduled.reportUrl!).catch(() => setError('Could not open this report'));
          }}
        />
      ) : null}
      <Timeline status={scheduled ? statusLabel(scheduled.status) : 'None scheduled'} />
      <Button
        label="Message your property manager"
        tone="outline"
        onPress={() => {
          if (!scheduled?.id) {
            router.push(messagePath('Routine inspection', 'Inspection'));
            return;
          }
          const subject = scheduled.title || 'Routine inspection';
          router.push(
            taskMessagePath({
              subject,
              category: 'Inspection',
              caseType: 'INSPECTION',
              caseId: scheduled.id,
            }),
          );
        }}
      />
    </Screen>
  );
}

export function RescheduleScreen() {
  const router = useRouter();
  const demo = useDemo();
  const params = useLocalSearchParams<{ inspection?: string | string[]; job?: string | string[] }>();
  const inspectionId = Array.isArray(params.inspection) ? params.inspection[0] : params.inspection;
  const jobId = Array.isArray(params.job) ? params.job[0] : params.job;
  const inspection = inspectionId ? demo.inspections.find((item) => item.id === inspectionId) : undefined;
  const job = jobId ? (demo.maintenanceAll.find((item) => item.id === jobId) ?? demo.maintenance.find((item) => item.id === jobId)) : undefined;
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<TimeSlot | null>(null);
  const [otherTime, setOtherTime] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <BackButton />
      <Text style={styles.h2}>Request reschedule</Text>
      {inspectionId && !inspection ? <Notice>This inspection is not on the selected property.</Notice> : null}
      {jobId && !job ? <Notice>This repair is not on your account.</Notice> : null}
      {inspection ? <Text style={styles.body}>{[inspection.title, inspection.address, inspection.when].filter(Boolean).join(' · ')}</Text> : null}
      {job ? <Text style={styles.body}>{[job.tracking, job.title, job.address].filter(Boolean).join(' · ')}</Text> : null}
      <Card>
        <Field label="Preferred date">
          <DatePickerField value={date} onChange={setDate} />
        </Field>
        <Field label="Time slot">
          <Choice selected={slot === TIME_SLOT.MORNING} title="Morning shift" body="9:00–12:00" onPress={() => setSlot(TIME_SLOT.MORNING)} />
          <Choice selected={slot === TIME_SLOT.AFTERNOON} title="Afternoon shift" body="13:00–16:00" onPress={() => setSlot(TIME_SLOT.AFTERNOON)} />
          <Choice selected={slot === TIME_SLOT.OTHER} title="Other" onPress={() => setSlot(TIME_SLOT.OTHER)} />
          {slot === TIME_SLOT.OTHER ? <Input value={otherTime} onChangeText={setOtherTime} /> : null}
        </Field>
        <Field label="Reason">
          <Input multiline value={reason} onChangeText={setReason} placeholder="Tell us why the current time does not work" />
        </Field>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          label={busy ? 'Sending…' : 'Send request'}
          onPress={() => {
            if (busy) return;
            const timeLabel = slot === TIME_SLOT.OTHER ? otherTime.trim() : slot ? TIME_SLOT_LABEL[slot] : '';
            if (!date.trim() || !slot || !timeLabel || !reason.trim()) {
              setError('Choose a date, a time slot, and a reason.');
              return;
            }
            if ((inspectionId && !inspection) || (jobId && !job)) return;
            setBusy(true);
            setError(null);
            const about = job
              ? `Repair ${job.tracking || job.id}: ${job.title}\n${job.address}`
              : inspection
                ? `${inspection.title} at ${inspection.address || 'this property'} on ${inspection.when || 'the booked date'}`
                : 'This appointment';
            return tenantApi
              .createMessage({
                subject: job ? `Reschedule repair ${job.tracking || ''}`.trim() : 'Reschedule request',
                body: `${about}\nPreferred date: ${formatDisplayDate(date.trim())}\nTime: ${slot === TIME_SLOT.OTHER ? `Other (${timeLabel})` : timeLabel}\n${reason.trim()}`,
                department: job ? 'MAINTENANCE' : 'INSPECTION',
                ...((job?.propertyId || inspection?.propertyId || demo.propertyUuid)
                  ? { propertyId: job?.propertyId || inspection?.propertyId || demo.propertyUuid || undefined }
                  : {}),
              })
              .then(() => {
                demo.notify('Reschedule request sent.');
                router.dismissTo(job ? `/flow/maintenance?job=${job.id}` : '/flow/inspection');
              })
              .catch((err) => {
                setError(err instanceof Error ? err.message : 'Could not send the request');
              })
              .finally(() => setBusy(false));
          }}
        />
      </Card>
    </Screen>
  );
}

const INSPECTION_FILTERS = ['All', 'Self inspection', 'Routine inspection', 'Ingoing', 'Open', 'Outgoing'] as const;

function inspectionKind(item: { type: string; flow: string | null; title: string }): (typeof INSPECTION_FILTERS)[number] {
  if (item.flow === 'self' || item.title === 'Self inspection') return 'Self inspection';
  if (item.type === 'ROUTINE') return 'Routine inspection';
  if (item.type === 'INGOING') return 'Ingoing';
  if (item.type === 'OPEN') return 'Open';
  if (item.type === 'OUTGOING') return 'Outgoing';
  return 'All';
}

export function InspectionsScreen() {
  const router = useRouter();
  const demo = useDemo();
  const [filter, setFilter] = useState<(typeof INSPECTION_FILTERS)[number]>('All');
  const selfId = routineSelfOpen(demo.routineAction?.status, demo.routineAction?.flow) ? demo.routineAction?.id ?? null : null;
  const rows = demo.inspections.map((item) => ({
    key: item.id,
    title: item.title,
    kind: inspectionKind(item),
    subtitle: [item.address, item.when].filter(Boolean).join(' · '),
    status: inspectionTask(item),
    href: inspectionPath(item.type, item.id, selfId),
  }));
  if (selfId && !demo.inspections.some((item) => item.id === selfId)) {
    rows.unshift({
      key: selfId,
      title: 'Self inspection',
      kind: 'Self inspection',
      subtitle: 'Photograph the rooms and submit',
      status: 'In progress' as const,
      href: '/flow/self-inspection',
    });
  }
  const filters = INSPECTION_FILTERS.filter((item) => item === 'All' || rows.some((row) => row.kind === item));
  const selected = filters.includes(filter) ? filter : 'All';
  const visible = rows.filter((item) => selected === 'All' || item.kind === selected);
  return (
    <Screen>
      <BackButton />
      <Text style={styles.h2}>Inspections</Text>
      <PropertyChip />
      {rows.length > 0 ? (
        <View style={styles.pills}>
          {filters.map((item) => (
            <Pressable key={item} accessibilityRole="button" onPress={() => setFilter(item)} style={[styles.pill, selected === item && styles.pillOn]}>
              <Text style={[styles.pillText, selected === item && styles.pillTextOn]}>{item}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {visible.length === 0 ? <Notice>{rows.length === 0 ? 'No inspection is on this tenancy yet.' : `No ${selected.toLowerCase()} is on this tenancy.`}</Notice> : null}
      {visible.map((item) => (
        <Card key={item.key} onPress={() => router.push(item.href)}>
          <View style={styles.between}>
            <Text numberOfLines={2} style={styles.rowTitle}>{item.title}</Text>
            <Tag label={item.status} tone={taskTone(item.status)} />
          </View>
          {item.subtitle ? <Text style={styles.muted}>{item.subtitle}</Text> : null}
        </Card>
      ))}
    </Screen>
  );
}

export function OpenInspectionScreen() {
  const router = useRouter();
  const { inspections } = useDemo();
  const opens = inspections.filter((item) => item.type === INSPECTION_TYPE.OPEN);
  const demo = useDemo();
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Open inspection" badge={opens.length ? 'Scheduled' : undefined} tone="green" />
      <PropertyChip />
      {opens.length === 0 ? <Notice>No open inspection is scheduled on this tenancy.</Notice> : null}
      {opens.map((item) => (
        <Card key={item.id}>
          <View style={styles.rowLine}>
            <Image source={require('../../assets/slice/date.png')} style={styles.dropIcon} />
            <View>
              <Text style={styles.title}>{item.when || 'Date not set'}</Text>
            </View>
          </View>
          <View style={styles.rowLine}>
            <Image source={require('../../assets/slice/property.png')} style={styles.dropIcon} />
            <Text style={styles.body}>Conducted by {demo.scenario.team}</Text>
          </View>
          <Text style={styles.muted}>{item.status}</Text>
          <View style={styles.row}>
            <View style={styles.grow}>
              <Button
                label="Confirm"
                onPress={() => {
                  demo.confirmInspection();
                }}
              />
            </View>
            <View style={styles.grow}>
              <Button label="Reschedule" tone="outline" onPress={() => router.push(`/flow/reschedule?inspection=${item.id}`)} />
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

export function ReportScreen() {
  const router = useRouter();
  const demo = useDemo();
  const [issue, setIssue] = useState('');
  const [photos, setPhotos] = useState<EvidenceFile[]>([]);
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [preview, setPreview] = useState<{ uri: string; index: number; video: boolean } | null>(null);
  const requestKey = useRef(`${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const properties = demo.tenancies.filter((tenancy, index, all) => {
    if (!tenancy.current || !tenancy.propertyId) return false;
    return all.findIndex((item) => item.propertyId === tenancy.propertyId) === index;
  });
  const selectedPropertyId =
    propertyId ??
    (properties.some((tenancy) => tenancy.propertyId === demo.propertyUuid) ? demo.propertyUuid : null) ??
    (properties.length === 1 ? properties[0].propertyId : null);
  const selectedProperty = properties.find((tenancy) => tenancy.propertyId === selectedPropertyId);

  function addPhotos(open: () => Promise<EvidenceFile[]>, failure: string) {
    if (picking || busy) return;
    if (photos.length >= REPAIR_PHOTO_LIMIT) {
      demo.notify('6 photos or videos is the maximum.');
      return;
    }
    setPicking(true);
    void open()
      .then((files) => {
        if (files.length === 0) return;
        setPhotos((current) => [...current, ...files].slice(0, REPAIR_PHOTO_LIMIT));
      })
      .catch((err) => demo.notify(err instanceof Error ? err.message : failure))
      .finally(() => setPicking(false));
  }

  function submit() {
    if (busy) return;
    const description = issue.trim();
    if (description.length < 5) {
      setError('Describe the issue in a few words.');
      return;
    }
    if (photos.length === 0) {
      setError('Add at least one photo or video.');
      return;
    }
    if (!selectedPropertyId) {
      setError(properties.length > 1 ? 'Choose the property for this repair.' : 'No current property is on this account.');
      return;
    }
    setError(null);
    setBusy(true);
    void demo
      .addMaintenance(description, false, photos, '', selectedPropertyId, requestKey.current)
      .then((createdId) => {
        if (createdId) router.replace(`/flow/maintenance?job=${createdId}`);
      })
      .finally(() => setBusy(false));
  }

  if (properties.length === 0) {
    return (
      <Screen>
        <BackButton />
        <FlowTitle title="Log a repair" />
        <Notice>A repair can be lodged only for an active tenancy. This account has no current property.</Notice>
      </Screen>
    );
  }

  return (
    <Screen
      avoidKeyboard
      footer={
        <View style={styles.stack}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button label={busy ? 'Sending…' : 'Submit'} disabled={busy || picking} onPress={submit} />
        </View>
      }
    >
      <BackButton />
      <FlowTitle title="Log a repair" />
      <PropertyChip address={selectedProperty?.address} />
      <Card>
        {properties.length > 1 && !selectedPropertyId ? (
          <Field label="Which property?">
            <View style={styles.stack}>
              {properties.map((tenancy) => {
                const selected = selectedPropertyId === tenancy.propertyId;
                return (
                  <Pressable
                    key={tenancy.propertyId}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setPropertyId(tenancy.propertyId)}
                    style={[styles.property, selected && styles.propertyOn]}
                  >
                    <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={18} color={selected ? colors.green : colors.muted} />
                    <View style={styles.grow}>
                      <Text style={styles.propertyTitle}>{tenancy.address}</Text>
                      <Text style={styles.muted}>{tenancy.place || 'Current tenancy'}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Field>
        ) : null}
        <Text style={styles.ask}>What needs repairing?</Text>
        <Input
          multiline
          scrollEnabled
          value={issue}
          onChangeText={setIssue}
          placeholder="Describe the fault"
          style={styles.issue}
        />
        <View style={styles.photoDrop}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (picking || busy) return;
              if (photos.length >= REPAIR_PHOTO_LIMIT) {
                demo.notify('6 photos or videos is the maximum.');
                return;
              }
              if (loadIssueCamera()) setCameraOpen(true);
              else void addPhotos(async () => {
                const file = await captureEvidence({ compress: true, imagesOnly: true });
                return file ? [file] : [];
              }, 'Could not open the camera');
            }}
            style={styles.photoTap}
          >
            <Ionicons name="camera" size={22} color={colors.greenDark} />
            <View style={styles.photoHead}>
              <Text style={styles.dropTitle}>{picking ? 'Saving photo…' : 'Take photo'}</Text>
              <Text style={styles.photoLimit}>×{REPAIR_PHOTO_LIMIT}</Text>
            </View>
            <Text style={styles.muted}>
              {photos.length}/{REPAIR_PHOTO_LIMIT}. Required. Use 0.5x, 1x or 2x.
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => addPhotos(() => pickEvidenceMany(REPAIR_PHOTO_LIMIT - photos.length, { compress: true }), 'Could not open the photo library')}
          >
            <Text style={styles.cameraLink}>Choose photo or video</Text>
          </Pressable>
        </View>
        {cameraOpen
          ? (() => {
              const Camera = loadIssueCamera();
              return Camera ? (
                <Camera
                  visible
                  remaining={REPAIR_PHOTO_LIMIT - photos.length}
                  onClose={() => setCameraOpen(false)}
                  onPhotos={(uris) => {
                    setCameraOpen(false);
                    addPhotos(
                      () => Promise.all(uris.map((uri, index) => evidenceFromPhotoUri(uri, photos.length + index))),
                      'Could not save the photo',
                    );
                  }}
                />
              ) : null;
            })()
          : null}
        {photos.length > 0 ? (
          <View style={styles.thumbs}>
            {photos.map((file, index) => {
              const video = file.mimeType.startsWith('video/');
              const uri = file.previewUri || (file.contentBase64 ? `data:${file.mimeType};base64,${file.contentBase64}` : '');
              return (
                <View key={`${file.previewUri ?? file.fileName}-${index}`} style={styles.thumbWrap}>
                  <Pressable
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`Preview ${file.fileName}`}
                    onPress={() => {
                      if (uri) setPreview({ uri, index, video });
                    }}
                    style={styles.thumb}
                  >
                    {video || !uri ? <Ionicons name="videocam" size={22} color={colors.green} /> : <Image source={{ uri }} style={styles.thumbImage} />}
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Remove ${file.fileName}`}
                    onPress={() => setPhotos((current) => current.filter((_, item) => item !== index))}
                    style={styles.thumbRemove}
                  >
                    <Ionicons name="close" size={14} color="#fff" />
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : null}
        <MediaPreview
          uri={preview?.uri ?? null}
          video={preview?.video}
          onClose={() => setPreview(null)}
          onRemove={
            preview
              ? () => {
                  const index = preview.index;
                  setPhotos((current) => current.filter((_, item) => item !== index));
                  setPreview(null);
                }
              : undefined
          }
        />
      </Card>
      <Modal visible={busy} transparent animationType="fade">
        <View style={styles.sending}>
          <ActivityIndicator size="large" color="#ffffff" />
          <Text style={styles.sendingText}>Sending…</Text>
        </View>
      </Modal>
    </Screen>
  );
}

const RESPONSIBILITY_LABEL = {
  tenant: 'You are responsible for this repair',
  landlord: 'The landlord is responsible for this repair',
  strata: 'Strata is responsible for this repair',
} as const;

function RepairDecisions({ job }: { job: ReturnType<typeof useDemo>['maintenance'][number] }) {
  const { notify, refreshAccount } = useDemo();
  const pending = job.questions.filter((question) => !question.answer);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const needsAck = job.responsibilityAckRequired && job.responsibilityAckStatus !== 'agreed' && job.responsibilityAckStatus !== 'disagreed';

  async function run(task: () => Promise<unknown>, saved: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await task();
      notify(saved);
      await refreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that');
    } finally {
      setBusy(false);
    }
  }

  if (!needsAck && pending.length === 0 && !job.completionApprovalPending) return null;

  return (
    <View style={styles.stack}>
      {job.responsibility ? <Text style={styles.body}>{RESPONSIBILITY_LABEL[job.responsibility]}</Text> : null}
      {needsAck ? (
        <>
          <Field label="Why you disagree">
            <Input value={reason} onChangeText={setReason} placeholder="Required if you disagree" />
          </Field>
          <Button
            label="I agree this repair is mine"
            onPress={() => run(() => tenantApi.ackRepairResponsibility(job.id, { agreed: true }), 'Responsibility saved')}
          />
          <Button
            label="I disagree"
            tone="secondary"
            onPress={() => {
              if (reason.trim().length < 3) {
                setError('Tell us why you disagree.');
                return;
              }
              return run(() => tenantApi.ackRepairResponsibility(job.id, { agreed: false, reason: reason.trim() }), 'Disagreement saved');
            }}
          />
        </>
      ) : null}
      {pending.map((question) => {
        const key = `${question.issueId}:${question.questionKey}`;
        return (
          <Field key={key} label={question.question}>
            <Input value={answers[key] ?? ''} onChangeText={(value) => setAnswers((current) => ({ ...current, [key]: value }))} />
          </Field>
        );
      })}
      {pending.length > 0 ? (
        <Button
          label="Send answers"
          onPress={() => {
            if (pending.some((question) => !(answers[`${question.issueId}:${question.questionKey}`] ?? '').trim())) {
              setError('Answer each question before sending.');
              return;
            }
            return run(
              () =>
                tenantApi.answerRepairQuestions(job.id, {
                  answers: pending.map((question) => ({
                    issueId: question.issueId,
                    questionKey: question.questionKey,
                    answer: (answers[`${question.issueId}:${question.questionKey}`] ?? '').trim(),
                  })),
                }),
              'Answers saved',
            );
          }}
        />
      ) : null}
      {job.completionApprovalPending ? (
        <Button
          label="The repair is finished"
          onPress={() => run(() => tenantApi.approveRepairCompletion(job.id), 'Repair marked finished')}
        />
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function isVideoUri(uri: string): boolean {
  return /\.(mp4|mov|m4v|webm|mkv)(\?|$)/i.test(uri);
}

function MediaPreview({
  uri,
  video = false,
  onClose,
  onRemove,
}: {
  uri: string | null;
  video?: boolean;
  onClose: () => void;
  onRemove?: () => void;
}) {
  const clip = Boolean(video || (uri && isVideoUri(uri)));
  return (
    <Modal visible={uri !== null} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.preview}>
        {uri && !clip ? <Image source={{ uri }} style={styles.previewImage} resizeMode="contain" /> : null}
        {uri && clip ? (
          <View style={styles.previewVideo}>
            <Ionicons name="videocam" size={42} color="#fff" />
            <Text style={styles.previewVideoText}>Video attached</Text>
          </View>
        ) : null}
        <View style={styles.previewBar}>
          {onRemove ? (
            <Pressable accessibilityRole="button" onPress={onRemove} style={styles.previewAction}>
              <Text style={styles.previewRemove}>Remove</Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.previewAction}>
            <Text style={styles.previewClose}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function RepairPhotos({ photos }: { photos: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <View style={styles.thumbs}>
        {photos.map((photo) =>
          /^https?:\/\//i.test(photo) ? (
            <Pressable
              key={photo}
              accessibilityRole="imagebutton"
              accessibilityLabel="Preview photo"
              onPress={() => setOpen(photo)}
              style={styles.thumb}
            >
              {isVideoUri(photo) ? (
                <Ionicons name="videocam" size={22} color={colors.green} />
              ) : (
                <Image source={{ uri: photo }} style={styles.thumbImage} />
              )}
            </Pressable>
          ) : (
            <Text key={photo} style={styles.muted}>
              {photo}
            </Text>
          ),
        )}
      </View>
      <MediaPreview uri={open} onClose={() => setOpen(null)} />
    </>
  );
}

function repairHeading(job: LiveMaintenance): string {
  if (job.category && job.category !== 'Repair' && job.category !== job.title) return job.category;
  return job.title;
}

function repairTone(status: string): 'amber' | 'green' | 'red' {
  const value = status.toUpperCase();
  if (value === 'COMPLETED') return 'green';
  if (value === 'CANCELLED') return 'red';
  return 'amber';
}

/**
 * Same order as the agent task: Reported, Assessed, Quotes, Approval, Work order, Job in progress, Completed.
 * The tenant timeline only names the four milestones the manager asked for.
 */
function ContactValue({ label, value, href }: { label: string; value: string; href?: string }) {
  const text = <Text style={styles.body}>{value}</Text>;
  return (
    <View style={styles.contactLine}>
      <Text style={styles.contactLabel}>{label}</Text>
      {value && href ? (
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(href)}>
          {text}
        </Pressable>
      ) : (
        text
      )}
    </View>
  );
}

function repairStage(job: LiveMaintenance): number {
  switch (job.status.toUpperCase()) {
    case 'OPEN':
      return job.responsibility ? 1 : 0;
    case 'QUOTING':
      return 2;
    case 'APPROVED':
      return 3;
    case 'SCHEDULED':
      return 5;
    case 'INVOICED':
    case 'COMPLETED':
      return 6;
    default:
      return 0;
  }
}

function repairTimeline(job: LiveMaintenance): { key: string; title: string; body?: string; when: string; done: boolean }[] {
  const status = job.status.toUpperCase();
  const stage = repairStage(job);
  const cancelled = status === 'CANCELLED';
  const completed = stage >= 6;
  const workIssued =
    stage >= 4 ||
    Boolean(job.handymanName || job.handymanPhone || job.handymanEmail);
  const inProgress = stage >= 1 || workIssued || completed;
  const steps: { key: string; title: string; body?: string; when: string; done: boolean }[] = [
    {
      key: 'created',
      title: 'Task created',
      body: job.type === 'TENANT_REQUEST' ? 'Submitted via tenant portal.' : undefined,
      when: job.createdAt ? formatDisplayDateTime(job.createdAt) : '',
      done: true,
    },
    {
      key: 'progress',
      title: 'In progress',
      when: '',
      done: inProgress,
    },
    {
      key: 'work-order',
      title: 'Work order issued',
      when: '',
      done: workIssued || completed,
    },
    {
      key: 'completed',
      title: 'Work completed',
      when: completed && job.completedDate ? formatDisplayDateTime(job.completedDate) : '',
      done: completed,
    },
  ];
  if (cancelled) {
    steps.push({ key: 'cancelled', title: 'Cancelled', when: '', done: true });
  }
  return steps;
}

function repairTask(item: LiveMaintenance): 'Action required' | 'In progress' | 'Completed' {
  if (item.scheduleApprovalPending || item.completionApprovalPending || item.responsibilityAckRequired) return 'Action required';
  const status = item.status.toUpperCase();
  if (status === 'COMPLETED' || status === 'CANCELLED') return 'Completed';
  return 'In progress';
}

function inspectionTask(item: { status: string; actionRequired?: boolean }): 'Action required' | 'In progress' | 'Completed' {
  const status = item.status.toUpperCase();
  if (status === 'COMPLETED' || status === 'PUBLISHED' || status === 'CANCELLED') return 'Completed';
  if (item.actionRequired) return 'Action required';
  return 'In progress';
}

function statusLabel(status: string): string {
  const words = status.replaceAll('_', ' ').toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

export function MaintenanceScreen() {
  const router = useRouter();
  const { job: jobParam } = useLocalSearchParams<{ job?: string | string[] }>();
  const jobId = Array.isArray(jobParam) ? jobParam[0] : jobParam;
  const { maintenance, maintenanceAll } = useDemo();
  const opened = jobId ? (maintenanceAll.find((item) => item.id === jobId) ?? maintenance.find((item) => item.id === jobId)) : undefined;
  const job = jobId ? opened : undefined;
  return (
    <Screen footer={!job ? <Button label="Report a repair" onPress={() => router.push('/flow/report')} /> : undefined}>
      <BackButton />
      {maintenance.length === 0 ? <Notice>No repairs.</Notice> : null}
      {jobId && !opened ? <Notice>This repair is not on your account.</Notice> : null}
      {!jobId ? <FlowTitle title="Repairs" /> : null}
      {!jobId ? <PropertyChip /> : null}
      {!jobId ? (
        maintenance.map((item) => {
          const status = repairTask(item);
          return (
            <Card key={item.id} onPress={() => router.push(`/flow/maintenance?job=${item.id}`)}>
              <View style={styles.between}>
                <Text numberOfLines={2} style={styles.rowTitle}>{item.title}</Text>
                <Tag label={status} tone={taskTone(status)} />
              </View>
              <Text style={styles.muted}>{[item.address, item.tracking].filter(Boolean).join(' · ')}</Text>
            </Card>
          );
        })
      ) : null}
      {job ? (
        <>
          <FlowTitle compact title={repairHeading(job)} badge={statusLabel(job.status)} tone={repairTone(job.status)} />
          <PropertyChip locked address={job.address || undefined} />
          <Card>
            <View style={styles.metaRow}>
              <View style={styles.grow}>
                {job.tracking ? <Text style={styles.tracking}>{job.tracking}</Text> : null}
                {job.category && job.category !== job.title && job.category !== repairHeading(job) ? <Text style={styles.muted}>{job.category}</Text> : null}
              </View>
              {job.createdAt ? <Text style={styles.reported}>Reported on {formatDisplayDate(job.createdAt)}</Text> : null}
            </View>
            {repairHeading(job) !== job.title ? <Text style={styles.body}>{job.title}</Text> : null}
            {job.photos.length > 0 ? <RepairPhotos photos={job.photos} /> : null}
            <RepairDecisions job={job} />
          </Card>
          <Card>
            <Text style={styles.sectionLabel}>Contacts</Text>
            {repairStage(job) >= 4 || (repairStage(job) >= 3 && (job.handymanName || job.handymanPhone || job.handymanEmail)) ? (
              <View style={styles.stack}>
                <Text style={styles.kicker}>Handyman</Text>
                <ContactValue label="Name" value={job.handymanName} />
                <ContactValue
                  label="Mobile"
                  value={job.handymanPhone}
                  href={job.handymanPhone ? `tel:${job.handymanPhone.replace(/\s/g, '')}` : undefined}
                />
                <ContactValue
                  label="Email"
                  value={job.handymanEmail}
                  href={job.handymanEmail ? `mailto:${job.handymanEmail}` : undefined}
                />
              </View>
            ) : null}
            {job.managerName || job.buildingName || job.strataName || repairStage(job) < 4 ? (
              <>
                <Text style={styles.title}>{job.managerName || job.buildingName || job.strataName || 'No contact assigned on this repair'}</Text>
                {job.managerPhone ? <Button label={job.managerPhone} tone="outline" onPress={() => Linking.openURL(`tel:${job.managerPhone.replace(/\s/g, '')}`)} /> : null}
                {job.managerEmail ? <Button label={job.managerEmail} tone="outline" onPress={() => Linking.openURL(`mailto:${job.managerEmail}`)} /> : null}
                {job.strataName && job.strataName !== (job.managerName || job.buildingName) ? (
                  <>
                    <Text style={styles.title}>{job.strataName}</Text>
                    {job.strataPlan ? <Text style={styles.muted}>{job.strataPlan}</Text> : null}
                    {job.strataPhone && job.strataPhone !== job.managerPhone ? <Button label={job.strataPhone} tone="outline" onPress={() => Linking.openURL(`tel:${job.strataPhone.replace(/\s/g, '')}`)} /> : null}
                    {job.strataEmail && job.strataEmail !== job.managerEmail ? <Button label={job.strataEmail} tone="outline" onPress={() => Linking.openURL(`mailto:${job.strataEmail}`)} /> : null}
                  </>
                ) : job.strataPlan ? <Text style={styles.muted}>{job.strataPlan}</Text> : null}
              </>
            ) : null}
          </Card>
          <View style={styles.stack}>
            <Button
              label="Message your agent"
              icon="chatbubble-ellipses"
              onPress={() =>
                router.push(
                  taskMessagePath({
                    subject: job.tracking ? `${job.tracking} — ${job.title}` : job.title,
                    category: 'Maintenance',
                    caseType: 'MAINTENANCE',
                    caseId: job.id,
                  }),
                )
              }
            />
            {job.scheduleApprovalPending ? <Button label="Respond to proposed time" tone="secondary" onPress={() => router.push(`/flow/appointment?job=${job.id}`)} /> : null}
          </View>
          <Card>
            <Text style={styles.sectionLabel}>Timeline</Text>
            {repairTimeline(job).map((event) => (
              <View key={event.key} style={styles.event}>
                <Ionicons name={event.done ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={event.done ? colors.green : '#c5cfc8'} />
                <View style={styles.grow}>
                  <Text style={event.done ? styles.title : styles.titlePending}>{event.title}</Text>
                  {event.body ? <Text style={styles.muted}>{event.body}</Text> : null}
                </View>
                {event.when ? <Text style={styles.reported}>{event.when}</Text> : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

export function AppointmentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ job?: string | string[] }>();
  const jobId = Array.isArray(params.job) ? params.job[0] : params.job;
  const { notify, maintenance, maintenanceAll, refreshAccount } = useDemo();
  const job = jobId ? (maintenanceAll.find((item) => item.id === jobId) ?? maintenance.find((item) => item.id === jobId)) : undefined;
  const slots = (job?.scheduleProposedTimes || '')
    .split(/\n|\/|·/)
    .map((item) => item.trim())
    .filter(Boolean);
  const [picked, setPicked] = useState(0);
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Repair appointment" badge={job?.scheduleApprovalPending ? 'Action required' : undefined} tone="amber" />
      <PropertyChip />
      <Card>
        {!job ? <Notice>Open this from the repair.</Notice> : null}
        {job?.tracking ? <Text style={styles.muted}>{job.tracking}</Text> : null}
        <Text style={styles.title}>{job ? job.title : 'Repair appointment'}</Text>
        <Text style={styles.kicker}>Contractor proposes</Text>
        {slots.length === 0 ? <Text style={styles.body}>No time has been proposed yet.</Text> : null}
        {slots.map((slot, index) => {
          const selected = index === picked;
          return (
            <Pressable key={slot} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setPicked(index)} style={[styles.slot, selected && styles.slotOn]}>
              <Image source={require('../../assets/slice/date.png')} style={styles.dropIcon} />
              <Text style={styles.body}>{slot}</Text>
              <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={selected ? colors.green : colors.muted} />
            </Pressable>
          );
        })}
        <View style={styles.row}>
        <View style={styles.grow}>
        <Button
          label="Confirm"
          disabled={!job}
          onPress={() => {
            if (!job) return Promise.resolve();
            return import('@/src/api/tenant').then(({ tenantApi }) =>
              tenantApi.respondSchedule(job.id, 'approved').then(async () => {
                await refreshAccount();
                notify('Appointment confirmed');
                router.replace(`/flow/maintenance?job=${job.id}`);
              }).catch((err) => notify(err instanceof Error ? err.message : 'Could not confirm the time')),
            );
          }}
        />
        </View>
        <View style={styles.grow}>
        <Button label="Reschedule" tone="outline" disabled={!job} onPress={() => { if (job) router.push(`/flow/reschedule?job=${job.id}`); }} />
        </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  h2: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 30, paddingHorizontal: 12, paddingVertical: 8 },
  pillOn: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { color: '#78857b', fontSize: 12, fontWeight: '600' },
  pillTextOn: { color: '#fff' },
  kicker: { color: colors.green, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  sectionLabel: { color: colors.greenDark, fontSize: 15, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  tracking: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  reported: { flexShrink: 0, color: colors.muted, fontSize: 12, textAlign: 'right' },
  event: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  titlePending: { color: '#9aa8a1', fontSize: 16, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  body: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  stack: { gap: 8 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', gap: 8 },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 12 },
  slotOn: { borderColor: colors.green, backgroundColor: colors.soft },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  rowTitle: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontWeight: '700' },
  ask: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  urgent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#f3d7a2',
    borderRadius: 16,
    padding: 14,
    backgroundColor: '#fff6e8',
  },
  urgentBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#c5d0c8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  urgentBoxOn: { borderColor: colors.amber, backgroundColor: colors.amber },
  urgentTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  chips: { flexDirection: 'row', gap: 6, alignSelf: 'stretch' },
  chip: { flex: 1, minWidth: 0, alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 4, paddingVertical: 7, backgroundColor: colors.card },
  issue: { height: 96, maxHeight: 96 },
  photoHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photoLimit: { color: colors.greenDark, fontSize: 13, fontWeight: '700' },
  contactLine: { gap: 2 },
  contactLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  sending: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: 'rgba(12,24,20,0.55)' },
  sendingText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  chipOn: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { width: '100%', textAlign: 'center', color: colors.ink, fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  photoDrop: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#c9ddd4', borderRadius: 16, alignItems: 'center', gap: 4, paddingVertical: 12, backgroundColor: '#f7fbf9' },
  photoTap: { alignItems: 'center', gap: 4 },
  cameraLink: { color: colors.greenDark, fontSize: 13, fontWeight: '700' },
  submitWrap: { alignItems: 'center' },
  dropIcon: { width: 22, height: 22 },
  dropTitle: { color: colors.greenDark, fontSize: 15, fontWeight: '700' },
  urgentHint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  urgentHintOn: { color: colors.amber },
  property: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 13,
    padding: 14,
    backgroundColor: colors.card,
  },
  propertyOn: { borderColor: colors.green, backgroundColor: colors.soft },
  propertyTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumbWrap: { width: 72, height: 72 },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 10,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: { width: 72, height: 72 },
  thumbRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(20,35,29,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { flex: 1, backgroundColor: 'rgba(12,24,20,0.94)', justifyContent: 'center' },
  previewImage: { width: '100%', height: '78%' },
  previewVideo: { alignItems: 'center', gap: 12 },
  previewVideoText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  previewBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  previewAction: { paddingVertical: 10, paddingHorizontal: 4 },
  previewRemove: { color: '#ffb4b4', fontSize: 16, fontWeight: '700' },
  previewClose: { color: '#fff', fontSize: 16, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 13 },
});
