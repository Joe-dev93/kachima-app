package toprf_test

import (
	"bytes"
	"testing"

	"github.com/bytemare/ecc"
	secretsharing "github.com/bytemare/secret-sharing"
	"github.com/bytemare/secret-sharing/keys"
	oprf "github.com/bytemare/voprf"
)

type fixture struct {
	globalKey *ecc.Scalar
	shares    []*keys.KeyShare
	blinded   *ecc.Element
}

func newFixture(t *testing.T) fixture {
	t.Helper()

	suite := oprf.Ristretto255Sha512
	globalKey := suite.Group().NewScalar().Random()
	shares, err := secretsharing.Shard(suite.Group(), globalKey, 2, 3)
	if err != nil {
		t.Fatalf("shard OPRF key: %v", err)
	}

	client := suite.Client()
	blinded := client.Blind([]byte("KACHIMA test credential input"))
	if blinded == nil {
		t.Fatal("OPRF client returned a nil blinded element")
	}

	return fixture{
		globalKey: globalKey,
		shares:    shares,
		blinded:   blinded,
	}
}

func evaluateWithShares(t *testing.T, f fixture, selected []*keys.KeyShare) []*oprf.ThresholdEvaluation {
	t.Helper()

	participantIDs := make([]uint16, len(selected))
	for i, share := range selected {
		participantIDs[i] = share.Identifier()
	}

	evaluations := make([]*oprf.ThresholdEvaluation, len(selected))
	for i, share := range selected {
		evaluations[i] = oprf.ThresholdEvaluate(
			oprf.Ristretto255Sha512.Group(),
			participantIDs,
			share,
			f.blinded,
		)
	}

	return evaluations
}

func TestAnyTwoOfThreeSharesReconstructTheReferenceEvaluation(t *testing.T) {
	f := newFixture(t)
	reference := oprf.Evaluate(f.globalKey, f.blinded).Encode()

	pairs := [][]*keys.KeyShare{
		{f.shares[0], f.shares[1]},
		{f.shares[0], f.shares[2]},
		{f.shares[1], f.shares[2]},
	}

	for i, pair := range pairs {
		t.Run(string(rune('A'+i)), func(t *testing.T) {
			evaluations := evaluateWithShares(t, f, pair)
			got := oprf.ThresholdCombine(evaluations).Encode()
			if !bytes.Equal(got, reference) {
				t.Fatal("two valid shares did not reproduce the reference OPRF evaluation")
			}
		})
	}
}

func TestThreeOfThreeSharesReconstructTheReferenceEvaluation(t *testing.T) {
	f := newFixture(t)
	reference := oprf.Evaluate(f.globalKey, f.blinded).Encode()
	evaluations := evaluateWithShares(t, f, f.shares)
	got := oprf.ThresholdCombine(evaluations).Encode()

	if !bytes.Equal(got, reference) {
		t.Fatal("three valid shares did not reproduce the reference OPRF evaluation")
	}
}

func TestOneShareDoesNotReconstructTheReferenceEvaluation(t *testing.T) {
	f := newFixture(t)
	reference := oprf.Evaluate(f.globalKey, f.blinded).Encode()
	evaluations := evaluateWithShares(t, f, f.shares[:1])
	got := oprf.ThresholdCombine(evaluations).Encode()

	if bytes.Equal(got, reference) {
		t.Fatal("one share unexpectedly reproduced the full OPRF evaluation")
	}
}
