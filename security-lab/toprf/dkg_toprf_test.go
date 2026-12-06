package toprf_test

import (
	"bytes"
	"testing"

	"github.com/bytemare/dkg"
	"github.com/bytemare/secret-sharing/keys"
	oprf "github.com/bytemare/voprf"
)

func generateDKGShares(t *testing.T) []*keys.KeyShare {
	t.Helper()

	const (
		threshold    = uint16(2)
		participants = uint16(3)
	)

	suite := dkg.Ristretto255Sha512
	participantsInProtocol := make([]*dkg.Participant, participants)
	for id := uint16(1); id <= participants; id++ {
		participant, err := suite.NewParticipant(id, threshold, participants)
		if err != nil {
			t.Fatalf("create DKG participant %d: %v", id, err)
		}
		participantsInProtocol[id-1] = participant
	}

	round1 := make([]*dkg.Round1Data, participants)
	for i, participant := range participantsInProtocol {
		data, err := participant.Start()
		if err != nil {
			t.Fatalf("DKG round 1 for participant %d: %v", participant.Identifier, err)
		}
		round1[i] = data
	}

	round2 := make([]map[uint16]*dkg.Round2Data, participants)
	for i, participant := range participantsInProtocol {
		data, err := participant.Continue(round1)
		if err != nil {
			t.Fatalf("DKG round 2 for participant %d: %v", participant.Identifier, err)
		}
		round2[i] = data
	}

	shares := make([]*keys.KeyShare, participants)
	for i, participant := range participantsInProtocol {
		recipientData := make([]*dkg.Round2Data, 0, participants-1)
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

		share, err := participant.Finalize(round1, recipientData)
		if err != nil {
			t.Fatalf("finalize DKG for participant %d: %v", participant.Identifier, err)
		}
		shares[i] = share
	}

	return shares
}

func evaluateDKGShares(t *testing.T, selected []*keys.KeyShare, blindedInput []byte) []byte {
	t.Helper()

	participantIDs := make([]uint16, len(selected))
	for i, share := range selected {
		participantIDs[i] = share.Identifier()
	}

	client := oprf.Ristretto255Sha512.Client()
	blinded := client.Blind(blindedInput)
	if blinded == nil {
		t.Fatal("OPRF client returned a nil blinded element")
	}

	evaluations := make([]*oprf.ThresholdEvaluation, len(selected))
	for i, share := range selected {
		evaluations[i] = oprf.ThresholdEvaluate(
			oprf.Ristretto255Sha512.Group(),
			participantIDs,
			share,
			blinded,
		)
	}

	return client.Finalize(oprf.ThresholdCombine(evaluations))
}

func TestDKGTwoOfThreeSharesProduceTheSameThresholdOPRFOutput(t *testing.T) {
	shares := generateDKGShares(t)
	input := []byte("KACHIMA DKG threshold test")

	pairs := [][]*keys.KeyShare{
		{shares[0], shares[1]},
		{shares[0], shares[2]},
		{shares[1], shares[2]},
	}

	// Each independent client execution uses its own OPRF blinding factor.
	// Compare the finalized output, not the blinded group elements.
	var reference []byte
	for i, pair := range pairs {
		output := evaluateDKGShares(t, pair, input)
		if i == 0 {
			reference = output
			continue
		}
		if !bytes.Equal(output, reference) {
			t.Fatalf("participant pair %d produced a different threshold OPRF output", i+1)
		}
	}
}

func TestOneDKGShareDoesNotProduceTheTwoOfThreeThresholdOutput(t *testing.T) {
	shares := generateDKGShares(t)
	input := []byte("KACHIMA DKG insufficient share test")

	expected := evaluateDKGShares(t, shares[:2], input)
	insufficient := evaluateDKGShares(t, shares[:1], input)

	if bytes.Equal(insufficient, expected) {
		t.Fatal("one DKG share unexpectedly produced the two-of-three threshold output")
	}
}
