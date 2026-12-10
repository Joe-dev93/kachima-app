package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"os"

	"github.com/bytemare/ecc"
	"github.com/bytemare/secret-sharing/keys"
	"github.com/bytemare/voprf"
)

type exportPayload struct {
	Shares []string `json:"shares"`
}

func main() {
	raw, err := io.ReadAll(os.Stdin)
	check(err, "read DKG pipe")
	defer clear(raw)

	var payload exportPayload
	check(json.Unmarshal(raw, &payload), "decode DKG pipe")
	if len(payload.Shares) != 3 {
		fail("expected exactly three DKG shares")
	}

	suite := voprf.Ristretto255Sha512
	group := suite.Group()
	shares := make([]*keys.KeyShare, len(payload.Shares))

	for i, encoded := range payload.Shares {
		wire, err := base64.StdEncoding.DecodeString(encoded)
		check(err, "decode ephemeral share")
		share := new(keys.KeyShare)
		check(share.Decode(wire), "decode DKG share with TOPRF dependency graph")
		clear(wire)

		if share.Group() != group || share.Identifier() != uint16(i+1) {
			fail("DKG share group or participant identifier mismatch")
		}
		if !share.PublicKey.Equal(group.Base().Multiply(share.SecretKey())) {
			fail("DKG share public key does not match its secret share")
		}
		if len(share.VssCommitment) != 2 || !share.VerificationKey.Equal(share.VssCommitment[0]) {
			fail("DKG share verification commitment is invalid")
		}
		shares[i] = share
	}

	for i := 1; i < len(shares); i++ {
		if !shares[0].VerificationKey.Equal(shares[i].VerificationKey) {
			fail("DKG participants do not share the same group verification key")
		}
		if len(shares[0].VssCommitment) != len(shares[i].VssCommitment) {
			fail("DKG commitment lengths differ")
		}
		for j := range shares[0].VssCommitment {
			if !shares[0].VssCommitment[j].Equal(shares[i].VssCommitment[j]) {
				fail("DKG participants do not share the same VSS commitments")
			}
		}
	}

	client := suite.Client()
	blinded := client.Blind([]byte("KACHIMA DKG-TOPRF interop"))
	pairs := [][2]int{{0, 1}, {0, 2}, {1, 2}}
	var reference []byte

	for _, pair := range pairs {
		ids := []uint16{shares[pair[0]].Identifier(), shares[pair[1]].Identifier()}
		evaluations := []*voprf.ThresholdEvaluation{
			voprf.ThresholdEvaluate(group, ids, shares[pair[0]], blinded),
			voprf.ThresholdEvaluate(group, ids, shares[pair[1]], blinded),
		}
		combined := voprf.ThresholdCombine(evaluations).Encode()
		if reference == nil {
			reference = combined
			continue
		}
		if !bytes.Equal(reference, combined) {
			fail("a 2-of-3 DKG subset produced a different TOPRF evaluation")
		}
	}

	oneShare := voprf.ThresholdEvaluate(
		group,
		[]uint16{shares[0].Identifier()},
		shares[0],
		blinded,
	).Evaluated.Encode()
	if bytes.Equal(reference, oneShare) {
		fail("one DKG share unexpectedly reproduced the 2-of-3 TOPRF evaluation")
	}

	fmt.Fprintln(os.Stdout, "PASS: DKG share encoding imports into TOPRF; all three 2-of-3 subsets agree; one share is insufficient")
}

func check(err error, operation string) {
	if err != nil {
		fail(operation)
	}
}

func fail(message string) {
	fmt.Fprintln(os.Stderr, message)
	os.Exit(1)
}

// Keep the wire shape strict: this tool accepts only the ephemeral JSON emitted
// by the paired DKG exporter and never prints any received secret material.
var _ ecc.Group
