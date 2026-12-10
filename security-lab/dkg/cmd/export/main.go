package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"

	"github.com/bytemare/dkg"
)

type exportPayload struct {
	Shares []string `json:"shares"`
}

// This command is a CI-only compatibility bridge. Its stdout is piped directly
// to the TOPRF module; no share material is written to a file or CI log.
func main() {
	const total, threshold = uint16(3), uint16(2)
	suite := dkg.Ristretto255Sha512

	participants := make([]*dkg.Participant, total)
	for id := uint16(1); id <= total; id++ {
		p, err := suite.NewParticipant(id, threshold, total)
		check(err)
		participants[id-1] = p
	}

	round1 := make([]*dkg.Round1Data, total)
	for i, p := range participants {
		var err error
		round1[i], err = p.Start()
		check(err)
		if round1[i] == nil {
			fail("DKG round 1 returned no package")
		}
	}

	round2 := make([]map[uint16]*dkg.Round2Data, total)
	for i, p := range participants {
		var err error
		round2[i], err = p.Continue(round1)
		check(err)
	}

	payload := exportPayload{Shares: make([]string, 0, total)}
	for _, p := range participants {
		incoming := make([]*dkg.Round2Data, 0, total-1)
		for _, sender := range round2 {
			if message := sender[p.Identifier]; message != nil {
				incoming = append(incoming, message)
			}
		}
		share, err := p.Finalize(round1, incoming)
		check(err)
		encoded := share.Encode()
		payload.Shares = append(payload.Shares, base64.StdEncoding.EncodeToString(encoded))
		clear(encoded)
	}

	if err := json.NewEncoder(os.Stdout).Encode(payload); err != nil {
		fail("could not encode ephemeral DKG share payload")
	}
}

func check(err error) {
	if err != nil {
		fail("DKG export test failed")
	}
}

func fail(message string) {
	fmt.Fprintln(os.Stderr, message)
	os.Exit(1)
}
