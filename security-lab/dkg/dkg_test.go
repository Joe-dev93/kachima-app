package dkg_test

import (
	"bytes"
	"testing"

	"github.com/bytemare/dkg"
	"github.com/bytemare/secret-sharing/keys"
	"github.com/bytemare/voprf"
)

func TestThreeParticipantsGenerateConsistentTwoOfThreeShares(t *testing.T) {
	const (
		threshold = uint16(2)
		total     = uint16(3)
	)

	suite := dkg.Ristretto255Sha512
	participants := make([]*dkg.Participant, total)
	for id := uint16(1); id <= total; id++ {
		participant, err := suite.NewParticipant(id, threshold, total)
		if err != nil {
			t.Fatalf("create participant %d: %v", id, err)
		}
		participants[id-1] = participant
	}

	round1 := make([]*dkg.Round1Data, total)
	for i, participant := range participants {
		data, err := participant.Start()
		if err != nil {
			t.Fatalf("start round 1 for participant %d: %v", participant.Identifier, err)
		}
		round1[i] = data
	}

	round2 := make([]map[uint16]*dkg.Round2Data, total)
	for i, participant := range participants {
		data, err := participant.Continue(round1)
		if err != nil {
			t.Fatalf("continue round 2 for participant %d: %v", participant.Identifier, err)
		}
		round2[i] = data
	}

	shares := make([]*keys.KeyShare, total)
	for i, participant := range participants {
		recipientData := make([]*dkg.Round2Data, 0, total-1)
		for _, senderData := range round2 {
			message := senderData[participant.Identifier]
			if message == nil {
				continue
			}
			if message.RecipientIdentifier != participant.Identifier {
				t.Fatalf("round 2 message for participant %d was addressed to %d",
					participant.Identifier, message.RecipientIdentifier)
			}
			recipientData = append(recipientData, message)
		}
		if len(recipientData) != int(total-1) {
			t.Fatalf("participant %d received %d round 2 messages; expected %d",
				participant.Identifier, len(recipientData), total-1)
		}

		share, err := participant.Finalize(round1, recipientData)
		if err != nil {
			t.Fatalf("finalize participant %d: %v", participant.Identifier, err)
		}
		shares[i] = share
	}

	groupVerificationKey := shares[0].VerificationKey()
	publicShares := make([]*keys.PublicKeyShare, total)
	for i, share := range shares {
		if !groupVerificationKey.Equal(share.VerificationKey()) {
			t.Fatalf("participant %d derived a different group verification key", i+1)
		}
		publicShares[i] = share.PublicKeyShare()
	}

	registry, err := keys.NewPublicKeyShareRegistry(
		suite.Group(),
		threshold,
		total,
		groupVerificationKey,
		publicShares,
	)
	if err != nil {
		t.Fatalf("build public key share registry: %v", err)
	}

	for _, publicShare := range registry.Shares() {
		if err := registry.ContainsPublicKey(publicShare.Identifier(), publicShare.PublicKey()); err != nil {
			t.Fatalf("validate public share %d: %v", publicShare.Identifier(), err)
		}
	}
}

// This interoperability test deliberately uses the DKG-generated private
// shares directly in TOPRF. It never reconstructs the group secret. Every
// 2-of-3 subset must produce the same blinded evaluation; one share alone
// must not produce that result.
func TestDKGSharesInteroperateWithThresholdOPRFWithoutReconstruction(t *testing.T) {
	const (
		threshold = uint16(2)
		total     = uint16(3)
	)

	dkgSuite := dkg.Ristretto255Sha512
	participants := make([]*dkg.Participant, total)
	for id := uint16(1); id <= total; id++ {
		participant, err := dkgSuite.NewParticipant(id, threshold, total)
		if err != nil {
			t.Fatalf("create participant %d: %v", id, err)
		}
		participants[id-1] = participant
	}

	round1 := make([]*dkg.Round1Data, total)
	for i, participant := range participants {
		data, err := participant.Start()
		if err != nil {
			t.Fatalf("start DKG round 1: %v", err)
		}
		round1[i] = data
	}

	round2 := make([]map[uint16]*dkg.Round2Data, total)
	for i, participant := range participants {
		data, err := participant.Continue(round1)
		if err != nil {
			t.Fatalf("continue DKG round 2: %v", err)
		}
		round2[i] = data
	}

	shares := make([]*keys.KeyShare, total)
	for i, participant := range participants {
		incoming := make([]*dkg.Round2Data, 0, total-1)
		for _, sender := range round2 {
			if message := sender[participant.Identifier]; message != nil {
				incoming = append(incoming, message)
			}
		}
		share, err := participant.Finalize(round1, incoming)
		if err != nil {
			t.Fatalf("finalize DKG participant %d: %v", participant.Identifier, err)
		}
		shares[i] = share
	}

	client := voprf.Ristretto255Sha512.Client()
	blinded := client.Blind([]byte("KACHIMA DKG-TOPRF interoperability test"))
	group := dkgSuite.Group()

	pairs := [][]int{{0, 1}, {0, 2}, {1, 2}}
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
			t.Fatalf("2-of-3 subset %v produced a different TOPRF evaluation", pair)
		}
	}

	oneShareEvaluation := voprf.ThresholdEvaluate(
		group,
		[]uint16{shares[0].Identifier()},
		shares[0],
		blinded,
	).Evaluated.Encode()
	if bytes.Equal(reference, oneShareEvaluation) {
		t.Fatal("one DKG share unexpectedly reproduced the 2-of-3 TOPRF evaluation")
	}
}
