// Organization statuses and access gate (Phase A: admin approval + email verification)
import { db } from "../firebase/app.js";
import { collection, doc, getDoc, getDocs, query, where } from "../vendor/firebase.js?v=3";

export const ORG_STATUS = {
  PENDING: "Pending Admin Approval",
  APPROVED_EMAIL: "Approved - Email Verification Pending",
  VERIFIED: "Verified - Account Active",
  INFO: "Additional Information Required",
  REJECTED: "Rejected"
};

export async function getMyOrg(uid, profile) {
  if (profile && profile.orgId) {
    const snap = await getDoc(doc(db, "organizations", profile.orgId));
    if (snap.exists()) return Object.assign({ id: snap.id }, snap.data());
  }
  const q = await getDocs(query(collection(db, "organizations"), where("ownerUid", "==", uid)));
  return q.empty ? null : Object.assign({ id: q.docs[0].id }, q.docs[0].data());
}

// Legacy users (no organization record) keep full access; organization users need a verified account
export async function orgAllowsAccess(uid, profile) {
  const org = await getMyOrg(uid, profile);
  return !org || org.status === ORG_STATUS.VERIFIED;
}

export async function loadOrgDocuments(orgId) {
  const snap = await getDocs(query(collection(db, "organizationDocuments"), where("orgId", "==", orgId)));
  return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
}

export const DOC_KINDS = [
  ["incorporation", "Certificate of Incorporation", true],
  ["trade", "Trade License", true],
  ["tin", "TIN Certificate", true],
  ["bin", "BIN Certificate", true],
  ["moa", "Memorandum of Association (MOA)", true],
  ["aoa", "Articles of Association (AOA)", true],
  ["other", "Other Supporting Documents", false]
];
