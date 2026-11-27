//! Voucher bytes. Frozen contract: AGENTS.md section 4.1 and docs/voucher-spec.md.
//! Must produce the same bytes as `sdk/voucher.ts` for every entry in
//! `sdk/test-vectors.json`.

use anchor_lang::prelude::*;

pub const VOUCHER_MAGIC: &[u8; 4] = b"TAB1";
pub const VOUCHER_LEN: usize = 108;

/// `"TAB1"` (4) | event (32) | stall (32) | tab (32) | cumulative u64 LE (8).
pub fn voucher_bytes(
    event: &Pubkey,
    stall: &Pubkey,
    tab: &Pubkey,
    cumulative_amount: u64,
) -> [u8; VOUCHER_LEN] {
    let mut out = [0u8; VOUCHER_LEN];
    out[0..4].copy_from_slice(VOUCHER_MAGIC);
    out[4..36].copy_from_slice(event.as_ref());
    out[36..68].copy_from_slice(stall.as_ref());
    out[68..100].copy_from_slice(tab.as_ref());
    out[100..108].copy_from_slice(&cumulative_amount.to_le_bytes());
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::str::FromStr;

    const VECTORS: &str = include_str!("../../../sdk/test-vectors.json");

    fn hex(s: &str) -> Vec<u8> {
        assert!(s.len() % 2 == 0, "odd hex length");
        (0..s.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&s[i..i + 2], 16).expect("bad hex"))
            .collect()
    }

    #[test]
    fn matches_sdk_test_vectors() {
        let doc: serde_json::Value = serde_json::from_str(VECTORS).expect("vectors json");
        let vectors = doc["vectors"].as_array().expect("vectors array");
        assert!(!vectors.is_empty());
        for v in vectors {
            let key = |name: &str| Pubkey::from_str(v[name].as_str().unwrap()).unwrap();
            let cumulative: u64 = v["cumulativeAmount"].as_str().unwrap().parse().unwrap();
            let bytes = voucher_bytes(&key("event"), &key("stall"), &key("tab"), cumulative);
            assert_eq!(
                bytes.to_vec(),
                hex(v["messageHex"].as_str().unwrap()),
                "voucher bytes differ from sdk vector (cumulative {cumulative})"
            );
        }
    }

    #[test]
    fn layout_offsets() {
        let e = Pubkey::new_from_array([1; 32]);
        let s = Pubkey::new_from_array([2; 32]);
        let t = Pubkey::new_from_array([3; 32]);
        let b = voucher_bytes(&e, &s, &t, 0x0102_0304_0506_0708);
        assert_eq!(&b[0..4], b"TAB1");
        assert!(b[4..36].iter().all(|x| *x == 1));
        assert!(b[36..68].iter().all(|x| *x == 2));
        assert!(b[68..100].iter().all(|x| *x == 3));
        assert_eq!(&b[100..108], &[8, 7, 6, 5, 4, 3, 2, 1]);
    }
}
