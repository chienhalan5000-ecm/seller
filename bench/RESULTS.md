# What the Kafka worker costs

2027-01-01, on the PC (16 threads, 15 GB RAM), while little else ran. Run again with `bench/run.sh`, format and rules: `labs/README.md` in `infra`.

- **Image:** about 3.4 MB larger with the extension `rdkafka` and its library, 1.6% of all files unpacked.
- **Memory of the worker:** just under 40 MB when nothing comes, just under 50 MB after 10,000 events that each store a row and send an event. The limit in
  `infra/compose/services/seller.yaml` is 128 MB, and PHP stops a script above 32 MB of its own.

Three starts each, files `out/2027-01-02-ecm73-collector-with-kafka.bench` and `out/2027-01-02-ecm73-collector-without-kafka.bench`. All traces were sent to a
server that took them. The run of the evening before, `out/2027-01-01-ecm73-*.bench`, had none, so the worker dropped most traces. Its memory was the same.

The first version of the worker did not survive this run: PHP stopped it at its memory limit of 32 MB while it handled the 10,000 events, because up to 2048
finished spans waited for the next second. Commands now send spans as soon as there are 512 (`TracingServiceProvider`).

Not measured: the highest rate of events, and memory over days.
