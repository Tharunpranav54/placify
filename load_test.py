"""Concurrent load test script to verify Placify stability under heavy traffic (e.g., 1000 virtual users)."""
import argparse
import concurrent.futures
import time
import urllib.request


def hit_endpoint(url: str, timeout: float = 10.0):
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            _ = resp.read()
            return resp.status == 200, (time.perf_counter() - t0) * 1000.0
    except Exception:
        return False, (time.perf_counter() - t0) * 1000.0


def main():
    parser = argparse.ArgumentParser(description="Placify Concurrent Load Test")
    parser.add_argument("--url", default="http://127.0.0.1:5000/api/public/courses", help="Target API URL")
    parser.add_argument("--users", type=int, default=1000, help="Total simulated requests")
    parser.add_argument("--concurrency", type=int, default=100, help="Simultaneous worker threads")
    args = parser.parse_args()

    print(f"Running {args.users} requests ({args.concurrency} simultaneous) against {args.url} ...")
    start = time.perf_counter()
    latencies = []
    ok_count = 0
    fail_count = 0

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        futures = [pool.submit(hit_endpoint, args.url) for _ in range(args.users)]
        for f in concurrent.futures.as_completed(futures):
            ok, ms = f.result()
            latencies.append(ms)
            if ok:
                ok_count += 1
            else:
                fail_count += 1

    elapsed = time.perf_counter() - start
    latencies.sort()
    p50 = latencies[len(latencies) // 2] if latencies else 0
    p95 = latencies[int(len(latencies) * 0.95)] if latencies else 0
    print(f"Done in {elapsed:.2f}s | RPS: {args.users / max(elapsed, 0.001):.1f}")
    print(f"OK: {ok_count} | Failed: {fail_count} | Median: {p50:.1f}ms | P95: {p95:.1f}ms")


if __name__ == "__main__":
    main()
